import {
  Controller,
  Post,
  Get,
  Body,
  Logger,
  HttpCode,
  HttpStatus,
  Req,
  Res,
  UseGuards,
  Param,
  BadRequestException,
} from '@nestjs/common';
import type { Response } from 'express';
import { ChatService } from './chat.service.js';
import { SendMessageDto } from './dto/send-message.dto.js';
import type { AuthenticatedRequest } from '../auth/interface/authenticated-request.interface.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('chat')
export class ChatController {
  private readonly logger = new Logger(ChatController.name);

  constructor(private readonly chatService: ChatService) {}

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getConversation(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    if (!id) {
      throw new BadRequestException('Conversation ID is required');
    }
    const result = await this.chatService.getConversationById(id, req.user);
    return result;
  }

  // @Post('messages')
  // @UseGuards(JwtAuthGuard)
  // @HttpCode(HttpStatus.OK)
  // async sendMessage(@Body() sendMessageDto: SendMessageDto, @Req() req: AuthenticatedRequest) {
  //   if (!sendMessageDto.conversationId) {
  //     sendMessageDto.conversationId = this.chatService.createConversationId();
  //   }

  //   const result = await this.chatService.generateReply(sendMessageDto, req.user);

  //   return {
  //     conversationId: sendMessageDto.conversationId,
  //     ...result,
  //     message: 'SuccessFull',
  //   };
  // }

  @Post('messages/stream')
  @UseGuards(JwtAuthGuard)
  async sendMessageStream(
    @Body() sendMessageDto: SendMessageDto,
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
  ) {
    if (!sendMessageDto.conversationId) {
      sendMessageDto.conversationId = this.chatService.createConversationId();
    }

    const conversationId = sendMessageDto.conversationId;
    const abortController = new AbortController();

    const onClose = () => {
      abortController.abort();
    };
    req.on('close', onClose);

    res.status(HttpStatus.OK);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const writeEvent = (event: string, data: unknown) => {
      if (res.writableEnded || abortController.signal.aborted) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    writeEvent('meta', { conversationId });

    try {
      const result = await this.chatService.generateReplyStream(
        sendMessageDto,
        req.user,
        {
          signal: abortController.signal,
          onDelta: (text) => writeEvent('delta', { text }),
          onToolStart: (toolNames) =>
            writeEvent('status', {
              status: toolNames.includes('search_documents')
                ? 'Searching documents...'
                : 'Running tools...',
            }),
        },
      );

      if (!abortController.signal.aborted) {
        writeEvent('done', {
          conversationId,
          format: result.format,
          content: result.content,
        });
      }
    } catch (error) {
      this.logger.error('SSE stream error:', error);
      writeEvent('error', {
        message:
          error instanceof Error
            ? error.message
            : 'Could not stream response',
      });
    } finally {
      req.off('close', onClose);
      if (!res.writableEnded) {
        res.end();
      }
    }
  }
}
