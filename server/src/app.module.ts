import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule } from '@nestjs/config';
import { ChatModule } from './modules/chat/chat.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DatabaseModule } from './infrastructure/database/database.module.js';
import { McpModule } from './modules/mcp/mcp.module.js';


@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: [
        `.env.${process.env.NODE_ENV || 'development'}`,
        `server/.env.${process.env.NODE_ENV || 'development'}`,
        '.env',
        'server/.env',
      ],
      isGlobal: true,
    }),
    //infrastructure modules 1st
    DatabaseModule,
    //feature modules
    ChatModule,
    AuthModule,
    McpModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
