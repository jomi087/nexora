import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NEXORA_SYSTEM_INSTRUCTION } from './prompts/system-instruction.js';

// sdk
import { OpenRouter } from '@openrouter/sdk';
import { ChatMessage, ConversationContext } from './chat-message.type.js';
import { SUMMARIZATION_PROMPT } from './prompts/summarization-prompt.js';
import { ChatMessages } from '@openrouter/sdk/models';
import { McpClientService } from '../../mcp/mcp-client.service.js';
import { z } from 'zod/v4';
import { DocumentService } from '../../document/document.service.js';
import { AvailableDocument } from '../../document/types/availableDocument.types.js';

@Injectable()
export class OpenRouterService {
  // NestJS logger used to record debugging information and errors.
  private readonly logger = new Logger(OpenRouterService.name);
  private readonly defaultModel: string;
  private readonly apiKey: string;
  private readonly openRouter: OpenRouter;
  private readonly MAX_TOOL_ROUNDS = 10;

  private readonly tools = [
    {
      type: 'function' as const,
      function: {
        name: 'search_documents',
        description:
          'Search Nexora’s PDF knowledge base, which contains both (1) public/global documents available to all users (such as Nexora Terms and Conditions and platform policies) and (2) the authenticated user’s own private uploaded PDFs (such as resumes, work experience, personal project documentation, certificates, or any other user-uploaded PDF). Always call this tool when the user asks about Terms and Conditions, platform policies, their own background/experience/skills/projects/certificates, or any specific topic that may be in their uploaded documents—even if the user does not explicitly mention a PDF or uploaded file. Examples: "What are the Terms and Conditions?", "Can I share my account?", "What is my professional experience?", "Summarize my projects", "What skills are on my resume?", "What does my certificate say?". Do not use it for simple greetings or purely general-knowledge questions.',
        parameters: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description:
                'A focused search query describing the information to find in public or user-uploaded PDF documents.',
            },
            scope: {
              type: 'string',
              enum: ['all', 'private', 'public'],
              description:
                'Optional visibility filter: "private" for user-uploaded PDFs (resume, projects, certificates), "public" for platform policies/terms, or "all" (default).',
            },
            filenames: {
              type: 'array',
              items: { type: 'string' },
              description:
                'Optional list of exact document filenames from AVAILABLE DOCUMENTS to restrict the search to specific PDFs.',
            },
            limit: {
              type: 'integer',
              minimum: 1,
              maximum: 15,
              description:
                'Optional maximum number of excerpts to retrieve (default 8, max 15).',
            },
          },
          required: ['query'],
          additionalProperties: false,
        },
      },
    },
  ];

  constructor(
    private readonly configService: ConfigService,
    private readonly mcpClientService: McpClientService,
    private readonly documentService: DocumentService,
  ) {
    const model =
      this.configService.get<string>('OPENROUTER_MODEL') ||
      process.env.OPENROUTER_MODEL ||
      'nvidia/nemotron-3-ultra-550b-a55b:free';

    const apiKey =
      this.configService.get<string>('OPENROUTER_API_KEY') ||
      process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
      throw new InternalServerErrorException(
        'OpenRouter is not configured properly (missing OPENROUTER_API_KEY)',
      );
    }

    this.apiKey = apiKey;
    this.defaultModel = model;

    // Initialize the OpenRouter SDK client with the API key.
    this.openRouter = new OpenRouter({
      apiKey: this.apiKey,
    });
  }

  // Creates the system instruction sent to the AI model.
  private getSystemInstruction(
    summary: string | null,
    availableDocuments: AvailableDocument[],
  ): string {
    let instruction = NEXORA_SYSTEM_INSTRUCTION;

    if (summary) {
      instruction += `
        Previous conversation summary:
        ${summary}
        Use this summary as additional context when answering the user.
      `;
    }

    if (availableDocuments.length > 0) {
      const publicDocuments = availableDocuments
        .filter((doc) => doc.visibility === 'public')
        .map((doc) => `- ${doc.filename}`)
        .join('\n');

      const privateDocuments = availableDocuments
        .filter((doc) => doc.visibility === 'private')
        .map((doc) => `- ${doc.filename}`)
        .join('\n');

      instruction += `

        AVAILABLE DOCUMENTS

        The following documents are available through the search_documents tool.

        Public documents:
        ${publicDocuments || '- None'}

        Documents uploaded by the current user:
        ${privateDocuments || '- None'}

        DOCUMENT RETRIEVAL RULE:
          When the user's question may be answered using any of the available documents, call search_documents before answering.

          - Use scope="private" for questions about the current user's personal information or uploaded documents, including resumes, experience, skills, education, projects, certificates, notes, and other personal files.
          - Use scope="public" for questions about platform rules, Terms and Conditions, policies, procedures, and other public documents.
          - Use scope="all" when the question may require information from both public and private documents.
          - Use filenames when targeting specific documents, provided the search_documents tool supports filename filtering.

          When relevant information spans multiple documents, retrieve information from the relevant sources and connect the supported facts into one coherent response.

          Do not assume document contents from filenames. Always retrieve relevant information using search_documents before answering.

          Never invent information that is not supported by the retrieved document content.
          Always respect the authenticated user's document access permissions.
      `;
    }

    return instruction;
  }

  // Summarizes the conversation history using the OpenRouter model.
  async summarizeConversation(
    previousSummary: string | null,
    messages: ChatMessage[],
  ): Promise<string> {
    const targetModel = this.defaultModel;

    this.logger.debug(
      `Summarizing conversation with OpenRouterSDK using model: ${targetModel}`,
    );

    const conversation = messages
      .map((message) => `${message.role}: ${message.content}`)
      .join('\n');
    const prompt = SUMMARIZATION_PROMPT(previousSummary, conversation);

    try {
      const response = await this.openRouter.chat.send({
        chatRequest: {
          model: targetModel,
          messages: [
            {
              role: 'system' as const,
              content: prompt,
            },
          ],
          temperature: 0.2,
          stream: false,
        },
      });

      const summary = response.choices?.[0]?.message?.content;

      if (typeof summary !== 'string' || !summary.trim()) {
        throw new BadGatewayException(
          'OpenRouter returned no text response for summary',
        );
      }

      return summary;
    } catch (error) {
      this.logger.error(
        `OpenRouter summarization failed on ${targetModel}:`,
        error,
      );

      if (error instanceof HttpException) {
        throw error;
      }

      throw new BadGatewayException(
        `OpenRouter summarization failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  private async executeToolCalls(
    toolCalls: Array<{
      id: string;
      function: { name: string; arguments: string };
    }>,
    userId: string,
    contents: ChatMessages[],
  ): Promise<void> {
    for (const toolCall of toolCalls) {
      const functionName = toolCall.function.name;
      this.logger.debug(`Executing tool: ${functionName}`);

      try {
        const args = JSON.parse(toolCall.function.arguments || '{}');
        let result: unknown;

        switch (functionName) {
          case 'search_documents': {
            const SearchDocumentsSchema = z
              .object({
                query: z.string().trim().min(1, 'Search query cannot be empty'),
                scope: z.enum(['all', 'private', 'public']).optional(),
                filenames: z.array(z.string().trim().min(1)).max(10).optional(),
                limit: z.number().int().min(1).max(15).optional(),
              })
              .strict();
            const parsed = SearchDocumentsSchema.safeParse(args);

            if (!parsed.success) {
              throw new BadRequestException('invalid tool arguments');
            }

            const output = await this.documentService.retrieveRelevantChunks(
              parsed.data.query,
              userId,
              {
                scope: parsed.data.scope,
                filenames: parsed.data.filenames,
                limit: parsed.data.limit,
              },
            );

            result =
              output.length > 0
                ? output
                : "couldn't find relevant information in the uploaded documents";
            break;
          }

          default:
            result = await this.mcpClientService.callTool(functionName, args);
        }

        contents.push({
          role: 'tool',
          toolCallId: toolCall.id,
          content: JSON.stringify({ result }),
        });
      } catch (error) {
        this.logger.error(`Tool execution failed: ${functionName}`, error);

        contents.push({
          role: 'tool',
          toolCallId: toolCall.id,
          content: JSON.stringify({
            error:
              error instanceof Error ? error.message : 'Tool execution failed',
          }),
        });
      }
    }
  }

  /**
   * Generates reply with tool invocation loop.
   */
  // async generateReply_SDK(
  //   context: ConversationContext,
  // ) {
  //   const targetModel = this.defaultModel;
  //   const mcpTools = await this.getOpenRouterTools();
  //   const tools = [...mcpTools, ...this.tools];

  //   this.logger.debug(
  //     `Generating reply with OpenRouterSDK using model: ${targetModel}`,
  //   );

  //   const contents: ChatMessages[] = [
  //     {
  //       role: 'system',
  //       content: this.getSystemInstruction(context.summary, context.availableDocuments),
  //     },
  //     ...context.messages.map((message) => ({
  //       role: message.role,
  //       content: message.content,
  //     })),
  //   ];

  //   let toolRounds = 0;

  //   try {
  //     while (true) {
  //       // STEP 1: Send conversation to the model.
  //       const response = await this.openRouter.chat.send({
  //         chatRequest: {
  //           model: targetModel,
  //           messages: contents,
  //           tools: tools.length > 0 ? tools : undefined,
  //           toolChoice: tools.length > 0 ? 'auto' : undefined,
  //           temperature: 0.2,
  //           stream: false,
  //         },
  //       });

  //       const assistantMessage = response.choices?.[0]?.message;

  //       if (!assistantMessage) {
  //         throw new BadGatewayException(
  //           'OpenRouter returned an empty response',
  //         );
  //       }

  //       // STEP 2: Check whether the model requested tools.
  //       const toolCalls = assistantMessage.toolCalls ?? [];
  //       this.logger.debug(`tool-call nos: ${toolCalls.length}`);

  //       // No tool calls means the model has generated its final response.
  //       if (toolCalls.length === 0) {
  //         const reply = assistantMessage.content;

  //         if (typeof reply !== 'string' || !reply.trim()) {
  //           throw new BadGatewayException(
  //             'OpenRouter returned no text response',
  //           );
  //         }

  //         return {
  //           format: 'text',
  //           content: reply,
  //         };
  //       }

  //       // STEP 3: Enforce the maximum number of tool-calling rounds.
  //       if (toolRounds >= this.MAX_TOOL_ROUNDS) {
  //         throw new BadGatewayException(
  //           `Maximum tool-calling rounds (${this.MAX_TOOL_ROUNDS}) exceeded`,
  //         );
  //       }

  //       toolRounds++;
  //       this.logger.debug(
  //         `Executing tool round ${toolRounds}/${this.MAX_TOOL_ROUNDS}`,
  //       );

  //       // STEP 4: Add the assistant's tool-call message.
  //       contents.push(assistantMessage);

  //       // STEP 5: Execute all requested tools.
  //       await this.executeToolCalls(toolCalls, context.userId, contents);

  //       this.logger.debug(
  //         `Executed ${toolCalls.length} function calls in round ${toolRounds}`,
  //       );
  //     }
  //   } catch (error) {
  //     this.logger.error(
  //       `OpenRouter generateReply failed on ${targetModel}:`,
  //       error,
  //     );

  //     if (error instanceof HttpException) {
  //       throw error;
  //     }

  //     throw new BadGatewayException(
  //       `OpenRouter request failed: ${error instanceof Error ? error.message : 'Service unavailable'}`,
  //     );
  //   }
  // }

  /**
   * Generates a streaming reply via OpenRouter SSE with full tool-calling support.
   */
  async generateReplyStream_SDK(
    context: ConversationContext,
    callbacks: {
      onDelta: (text: string) => void;
      onToolStart?: (toolNames: string[]) => void;
      signal?: AbortSignal;
    },
  ): Promise<{ format: string; content: string }> {
    const targetModel = this.defaultModel;
    const mcpTools = await this.getOpenRouterTools();
    const tools = [...mcpTools, ...this.tools];

    this.logger.debug(
      `Streaming reply with OpenRouterSDK using model: ${targetModel}`,
    );

    const contents: ChatMessages[] = [
      {
        role: 'system',
        content: this.getSystemInstruction(
          context.summary,
          context.availableDocuments,
        ),
      },
      ...context.messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
    ];

    let toolRounds = 0;

    try {
      while (true) {
        if (callbacks.signal?.aborted) {
          return { format: 'text', content: '' };
        }

        const stream = await this.openRouter.chat.send(
          {
            chatRequest: {
              model: targetModel,
              messages: contents,
              tools: tools.length > 0 ? tools : undefined,
              toolChoice: tools.length > 0 ? 'auto' : undefined,
              temperature: 0.2,
              stream: true,
            },
          },
          callbacks.signal
            ? { fetchOptions: { signal: callbacks.signal } }
            : undefined,
        );

        let roundContent = '';
        const toolCallsByIndex = new Map<
          number,
          {
            id: string;
            type: 'function';
            function: { name: string; arguments: string };
          }
        >();

        for await (const chunk of stream) {
          if (callbacks.signal?.aborted) {
            return { format: 'text', content: roundContent };
          }

          if (chunk.error) {
            throw new BadGatewayException(
              chunk.error.message || 'OpenRouter stream error',
            );
          }

          const delta = chunk.choices?.[0]?.delta;
          if (!delta) continue;

          if (typeof delta.content === 'string' && delta.content.length > 0) {
            roundContent += delta.content;
            callbacks.onDelta(delta.content);
          }

          if (Array.isArray(delta.toolCalls)) {
            for (const tc of delta.toolCalls) {
              const existing = toolCallsByIndex.get(tc.index) ?? {
                id: tc.id ?? `call_${tc.index}`,
                type: 'function' as const,
                function: { name: '', arguments: '' },
              };

              if (tc.id) existing.id = tc.id;
              if (tc.function?.name) {
                existing.function.name += tc.function.name;
              }
              if (tc.function?.arguments) {
                existing.function.arguments += tc.function.arguments;
              }

              toolCallsByIndex.set(tc.index, existing);
            }
          }
        }

        const toolCalls = Array.from(toolCallsByIndex.entries())
          .sort(([a], [b]) => a - b)
          .map(([, tc]) => tc);

        if (toolCalls.length === 0) {
          if (!roundContent.trim()) {
            throw new BadGatewayException(
              'OpenRouter returned no text response',
            );
          }

          return {
            format: 'text',
            content: roundContent,
          };
        }

        if (toolRounds >= this.MAX_TOOL_ROUNDS) {
          throw new BadGatewayException(
            `Maximum tool-calling rounds (${this.MAX_TOOL_ROUNDS}) exceeded`,
          );
        }

        toolRounds++;
        callbacks.onToolStart?.(toolCalls.map((tc) => tc.function.name));

        contents.push({
          role: 'assistant',
          content: roundContent || null,
          toolCalls,
        });

        await this.executeToolCalls(toolCalls, context.userId, contents);
      }
    } catch (error) {
      if (callbacks.signal?.aborted) {
        return { format: 'text', content: '' };
      }

      this.logger.error(
        `OpenRouter generateReplyStream failed on ${targetModel}:`,
        error,
      );

      if (error instanceof HttpException) {
        throw error;
      }

      throw new BadGatewayException(
        `OpenRouter request failed: ${error instanceof Error ? error.message : 'Service unavailable'}`,
      );
    }
  }

  async getOpenRouterTools() {
    const tools = await this.mcpClientService.getTools();

    return tools.map((tool) => ({
      type: 'function' as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema,
      },
    }));
  }
}
