import { Module } from '@nestjs/common';
import { DocumentService } from './document.service.js';
import { PdfExtractor } from './extractors/pdf.extractor.js';
import { DocumentController } from './document.controller.js';
import { EmbeddingModule } from '../embedding/embedding.module.js';
import { DocumentRepository } from './document.repository.js';
import { TextChunker } from './chunkers/text-chunker.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Document } from '../../infrastructure/database/entities/document.entity.js';
import { DocumentChunk } from '../../infrastructure/database/entities/document-chunk.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Document, DocumentChunk]),
    EmbeddingModule,
  ],
  providers: [PdfExtractor, DocumentService, DocumentRepository, TextChunker],
  exports: [PdfExtractor, DocumentService],
  controllers: [DocumentController],
})
export class DocumentModule {}
