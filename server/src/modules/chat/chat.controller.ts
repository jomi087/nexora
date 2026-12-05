import {
  Controller,
  Post,
  Get,
  Body,
  Logger,
  HttpCode,
  HttpStatus,
  Req,
  UseGuards,
  Param,
  BadRequestException,
} from '@nestjs/common';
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

  @Post('messages')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async sendMessage(@Body() sendMessageDto: SendMessageDto, @Req() req: AuthenticatedRequest) {
    if (!sendMessageDto.conversationId) {
      sendMessageDto.conversationId = this.chatService.createConversationId();
    }

    const result = await this.chatService.generateReply(sendMessageDto, req.user);

    return {
      conversationId: sendMessageDto.conversationId,
      ...result,
      message: 'SuccessFull',
    };
  }
}
