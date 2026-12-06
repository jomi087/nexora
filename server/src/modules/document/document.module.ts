import { Module } from '@nestjs/common';
import { DocumentService } from './document.service.js';
import { PdfExtractor } from './extractors/pdf.extractor.js';
import { DocumentController } from './document.controller.js';
import { EmbeddingModule } from '../embedding/embedding.module.js';
import { DocumentRepository } from './document.repository.js';
import { TextChunker } from './chunkers/text-chunker.js';

@Module({
  imports: [EmbeddingModule, ],
  providers: [PdfExtractor, DocumentService, DocumentRepository, TextChunker],
  exports: [PdfExtractor, DocumentService],
  controllers: [DocumentController],
})
export class DocumentModule {}
