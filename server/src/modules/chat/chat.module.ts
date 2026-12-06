import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { ChatService } from './chat.service.js';
import { ChatController } from './chat.controller.js';
import { OpenRouterService } from './ai/openrouter.service.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Conversation } from '../../infrastructure/database/entities/conversation.entity.js';
import { Message } from '../../infrastructure/database/entities/message.entity.js';
import { McpModule } from '../mcp/mcp.module.js';
import { DocumentModule } from '../document/document.module.js';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Conversation, Message]),
    DocumentModule,
    McpModule,
  ],
  controllers: [ChatController],
  providers: [ChatService, OpenRouterService],
  exports: [],
})
export class ChatModule {}
