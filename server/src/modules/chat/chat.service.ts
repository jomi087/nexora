import {
  Injectable,
  BadRequestException,
  BadGatewayException,
  Logger,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { SendMessageDto } from './dto/send-message.dto.js';
import { ChatMessage } from './ai/chat-message.type.js';
import { randomUUID } from 'crypto';
import { OpenRouterService } from './ai/openrouter.service.js';

import type { AuthenticatedUser } from '../auth/interface/authenticated-user.interface.js';
import { DataSource, In, Repository } from 'typeorm';
import { Conversation } from '../../infrastructure/database/entities/conversation.entity.js';
import {
  Message,
  MessageRole,
} from '../../infrastructure/database/entities/message.entity.js';
import { InjectRepository } from '@nestjs/typeorm';
import { ExistingConversation } from './types/conversation.types.js';
import { DocumentService } from '../document/document.service.js';

export type GenerateReplyResult = {
  format: string;
  content: string;
  approval?: never;
};

/**
 * Handles conversation history, AI response generation, document-based Q&A,
 * roadmap generation, and streaming responses.
 */
@Injectable()
export class ChatService {
  // Number of recent messages to retain without summarization.
  private readonly RECENT_MESSAGE_LIMIT = 10;

  // Number of older messages to process in each summarization batch.
  private readonly SUMMARY_BATCH_SIZE = 5;

  private readonly logger = new Logger(ChatService.name);

  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,

    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,

    private readonly dataSource: DataSource,

    private readonly openRouter: OpenRouterService,

    private readonly documentService: DocumentService,
  ) {}

  /**
   * Prepares the conversation context for the next AI response.
   *
   * Responsibilities:
   * 1. Ensure the conversation exists.
   * 2. Save the incoming user message.
   * 3. Retrieve the existing conversation summary and un-summarized messages.
   * 4. Summarize older messages when the configured batch size is reached.
   * 5. Return the updated summary and remaining messages.
   */
  private async getConversationHistory(
    sendMessageDto: SendMessageDto,
    user: AuthenticatedUser,
  ) {
    const conversationId = sendMessageDto.conversationId as string;

    if (!conversationId) {
      throw new BadRequestException('Conversation ID is required');
    }

    let existingConversation: ExistingConversation | null =
      await this.conversationRepository.findOne({
        where: {
          id: conversationId,
        },
        select: {
          userId: true,
          summary: true,
        },
      });

    if (existingConversation) {
      if (existingConversation.userId !== user.sub) {
        throw new ForbiddenException(
          'You do not have permission to access this conversation',
        );
      }
    } else {
      try {
        const savedConversation = await this.conversationRepository.save({
          id: conversationId,
          userId: user.sub,
        });

        existingConversation = {
          userId: savedConversation.userId,
          summary: savedConversation.summary,
        };
      } catch (error) {
        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === '23505'
        ) {
          throw new ConflictException('Conversation already exists');
        }

        throw error;
      }
    }

    // Persist the incoming user message.
    await this.messageRepository.save({
      conversationId,
      role: MessageRole.USER,
      content: sendMessageDto.message,
    });

    // Retrieve messages that have not yet been summarized.
    let [conversation, messages] = await Promise.all([
      Promise.resolve(existingConversation),

      this.messageRepository.find({
        where: {
          conversationId,
          isSummarized: false,
        },
        order: {
          createdAt: 'ASC',
        },
      }),
    ]);

    if (!conversation) {
      throw new BadRequestException('Conversation ID is required');
    }

    const previousSummary = conversation.summary ?? null;

    // Separate older messages from the most recent messages.
    const olderMessages = messages.slice(
      0,
      Math.max(0, messages.length - this.RECENT_MESSAGE_LIMIT),
    );

    // Select the next batch of older messages for summarization.
    const messagesToSummarize =
      olderMessages.length >= this.SUMMARY_BATCH_SIZE
        ? olderMessages.slice(0, this.SUMMARY_BATCH_SIZE)
        : [];

    if (messagesToSummarize.length > 0) {
      const updatedSummary = await this.openRouter.summarizeConversation(
        previousSummary,
        messagesToSummarize.map((message) => ({
          role: message.role as ChatMessage['role'],
          content: message.content,
        })),
      );

      if (!updatedSummary.trim()) {
        throw new BadGatewayException('Generated summary is empty');
      }

      const messageIds = messagesToSummarize.map((message) => message.id);

      // Update the conversation and messages in one transaction.
      await this.dataSource.transaction(async (manager) => {
        const conversationRepo = manager.getRepository(Conversation);
        const messageRepo = manager.getRepository(Message);

        await conversationRepo.update(
          { id: conversationId },
          { summary: updatedSummary },
        );

        await messageRepo.update(
          {
            id: In(messageIds),
            conversationId,
            isSummarized: false,
          },
          {
            isSummarized: true,
          },
        );
      });

      // Keep the in-memory conversation object synchronized.
      conversation.summary = updatedSummary;

      // Remove summarized messages from the remaining history.
      const summarizedIds = new Set(messageIds);

      messages = messages.filter((message) => !summarizedIds.has(message.id));
    }

    // Return the summary and remaining messages as the AI conversation context.
    return {
      summary: conversation.summary ?? null,
      messages: messages.map((message) => ({
        role: message.role as ChatMessage['role'],
        content: message.content,
      })),
    };
  }

  /** Generates a unique ID for a new conversation. */
  createConversationId(): string {
    return randomUUID();
  }

  async getConversationById(conversationId: string, user: AuthenticatedUser) {
    const messages = await this.messageRepository.find({
      where: {
        conversationId,
        conversation: {
          userId: user.sub,
        },
      },
      select: {
        role: true,
        content: true,
      },
      order: {
        createdAt: 'ASC',
      },
    });

    if (messages.length === 0) {
      const conversationExists = await this.conversationRepository.exists({
        where: {
          id: conversationId,
          userId: user.sub,
        },
      });

      if (!conversationExists) {
        throw new NotFoundException('Conversation not found');
      }
    }

    return messages.map((message) => ({
      role: message.role as ChatMessage['role'],
      content: message.content,
      type: 'text',
    }));
  }

  /**
   * Generates a complete AI response based on the detected user intent.
   *
   * Supported response types:
   * - DOCUMENT_QA: Retrieves relevant document content and generates an answer.
   * - ROADMAP: Generates a structured roadmap response.
   * - Default: Generates a standard text response.
   */
  // async generateReply(
  //   sendMessageDto: SendMessageDto,
  //   user: AuthenticatedUser,
  // ): Promise<GenerateReplyResult> {  
  //   const conversationId = sendMessageDto.conversationId!;

  //   // Retrieve the conversation history and summarize older messages if necessary.
  //   const [conversationContext, availableDocuments] = await Promise.all([
  //     this.getConversationHistory(sendMessageDto, user),
  //     this.documentService.getAvailableDocumentNames(user.sub),
  //   ]);

  //   // Generate a standard text response for all other detected intents.
  //   const result = await this.openRouter.generateReply_SDK({
  //     ...conversationContext,
  //     userId: user.sub,
  //     conversationId,
  //     availableDocuments,
  //   });

  //   // Persist the generated assistant response in the conversation history.
  //   await this.messageRepository.save({
  //     conversationId: sendMessageDto.conversationId!,
  //     role: MessageRole.ASSISTANT,
  //     content: result.content,
  //   });

  //   return {
  //     format: result.format,
  //     content: result.content,
  //   };
  // }

  /**
   * Streams an AI response token-by-token and persists the completed reply.
   */
  async generateReplyStream(
    sendMessageDto: SendMessageDto,
    user: AuthenticatedUser,
    callbacks: {
      onDelta: (text: string) => void;
      onToolStart?: (toolNames: string[]) => void;
      signal?: AbortSignal;
    },
  ): Promise<GenerateReplyResult> {
    const conversationId = sendMessageDto.conversationId!;

    const [conversationContext, availableDocuments] = await Promise.all([
      this.getConversationHistory(sendMessageDto, user),
      this.documentService.getAvailableDocumentNames(user.sub),
    ]);

    const result = await this.openRouter.generateReplyStream_SDK(
      {
        ...conversationContext,
        userId: user.sub,
        conversationId,
        availableDocuments,
      },
      callbacks,
    );

    if (!callbacks.signal?.aborted && result.content.trim()) {
      await this.messageRepository.save({
        conversationId,
        role: MessageRole.ASSISTANT,
        content: result.content,
      });
    }

    return {
      format: result.format,
      content: result.content,
    };
  }
}
