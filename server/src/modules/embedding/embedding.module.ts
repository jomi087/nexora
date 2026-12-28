import { Module } from '@nestjs/common';
import { GeminiEmbeddingService } from './gemini-embedding.service.js';

@Module({
  providers: [GeminiEmbeddingService],
  exports: [GeminiEmbeddingService],
})
export class EmbeddingModule {}
