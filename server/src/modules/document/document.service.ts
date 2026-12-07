import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PdfExtractor } from './extractors/pdf.extractor.js';
import { TextChunker } from './chunkers/text-chunker.js';
import { GeminiEmbeddingService } from '../embedding/gemini-embedding.service.js';
import { DocumentRepository } from './document.repository.js';

@Injectable()
export class DocumentService {
  constructor(
    private readonly textChunker: TextChunker,
    private readonly pdfExtractor: PdfExtractor,
    private readonly embeddingService: GeminiEmbeddingService,
    private readonly documentRepository: DocumentRepository,
  ) {}

  private async extractText(buffer: Buffer, mimeType: string): Promise<string> {
    if (mimeType !== 'application/pdf') {
      throw new BadRequestException('Unsupported document format');
    }

    return this.pdfExtractor.extract(buffer);
  }

  private async extractAndChunk(
    buffer: Buffer,
    mimeType: string,
  ): Promise<string[]> {
    const text = await this.extractText(buffer, mimeType);
    return this.textChunker.split(text);
  }

  private async extractChunkAndEmbed(
    buffer: Buffer,
    mimeType: string,
  ): Promise<{ chunk: string; embedding: number[] }[]> {
    const chunks = await this.extractAndChunk(buffer, mimeType);
    const embeddings = await this.embeddingService.generateEmbeddings(chunks);

    return chunks.map((chunk, index) => ({
      chunk,
      embedding: embeddings[index],
    }));
  }

  /*******************************************************************************************************************************************
   *******************************************************************************************************************************************/

  async processAndSaveDocument(
    filename: string,
    mimeType: string,
    buffer: Buffer,
    userId: string | null = null,
  ) {
    const chunks = await this.extractChunkAndEmbed(buffer, mimeType);

    return this.documentRepository.saveDocument({
      userId,
      filename,
      mimeType,
      chunks,
    });
  }

  async retrieveRelevantChunks(question: string, userId: string) {
    const embedding = await this.embeddingService.generateEmbedding(question);

    const output = await this.documentRepository.searchSimilarChunks(
      embedding,
      userId,
    );
    // console.log('output', output);

    return output;
  }

  async getUserDocuments(userId: string) {
    return this.documentRepository.findUserDocuments(userId);
  }

  async deleteUserDocument(documentId: string, userId: string) {
    const deleted = await this.documentRepository.deleteUserDocument(
      documentId,
      userId,
    );

    if (!deleted) {
      throw new NotFoundException('Document not found');
    }

    return { deleted: true, documentId };
  }

  
  async getAvailableDocumentNames(userId: string) {
    return this.documentRepository.findAvailableDocumentNames(userId);
  }
}
