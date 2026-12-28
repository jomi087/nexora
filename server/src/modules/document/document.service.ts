import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PdfExtractor } from './extractors/pdf.extractor.js';
import { TextChunker } from './chunkers/text-chunker.js';
import { GeminiEmbeddingService } from '../embedding/gemini-embedding.service.js';
import {
  DocumentRepository,
  DocumentScope,
  RetrievedChunkRow,
} from './document.repository.js';

export interface RetrieveChunksOptions {
  scope?: DocumentScope;
  filenames?: string[];
  limit?: number;
}

export interface RetrievedDocumentExcerpt {
  chunkIndex: number;
  content: string;
  relevanceScore: number;
}

export interface RetrievedDocumentContext {
  filename: string;
  visibility: 'public' | 'private';
  excerpts: RetrievedDocumentExcerpt[];
}

@Injectable()
export class DocumentService {
  private readonly DEFAULT_RESULT_LIMIT = 8;
  private readonly MAX_RESULT_LIMIT = 15;
  private readonly MIN_SIMILARITY_THRESHOLD = 0.25;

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

  async retrieveRelevantChunks(
    question: string,
    userId: string,
    options: RetrieveChunksOptions = {},
  ): Promise<RetrievedDocumentContext[]> {
    const limit = Math.min(
      Math.max(options.limit ?? this.DEFAULT_RESULT_LIMIT, 1),
      this.MAX_RESULT_LIMIT,
    );
    const candidateLimit = Math.min(Math.max(limit * 3, 24), 40);

    const embedding = await this.embeddingService.generateEmbedding(question);

    const candidates = await this.documentRepository.searchSimilarChunks(
      embedding,
      userId,
      {
        queryText: question,
        scope: options.scope ?? 'all',
        filenames: options.filenames,
        limit: candidateLimit,
      },
    );

    const relevant = candidates.filter(
      (chunk) =>
        chunk.similarity >= this.MIN_SIMILARITY_THRESHOLD ||
        chunk.keywordScore > 0,
    );

    if (relevant.length === 0) {
      return [];
    }

    const selected = this.selectDiverseChunks(relevant, limit);
    return this.groupChunksByDocument(selected);
  }

  /**
   * Balances top-scoring chunks across documents via round-robin so a single
   * long document does not crowd out relevant excerpts from other documents.
   */
  private selectDiverseChunks(
    candidates: RetrievedChunkRow[],
    limit: number,
  ): RetrievedChunkRow[] {
    const byDocument = new Map<string, RetrievedChunkRow[]>();

    for (const chunk of candidates) {
      const list = byDocument.get(chunk.documentId) ?? [];
      list.push(chunk);
      byDocument.set(chunk.documentId, list);
    }

    const queues = Array.from(byDocument.values());
    const selected: RetrievedChunkRow[] = [];
    let round = 0;

    while (selected.length < limit) {
      let addedInRound = false;

      for (const queue of queues) {
        if (round < queue.length) {
          selected.push(queue[round]);
          addedInRound = true;
          if (selected.length >= limit) {
            break;
          }
        }
      }

      if (!addedInRound) {
        break;
      }
      round++;
    }

    return selected;
  }

  /**
   * Groups selected chunks by document and orders excerpts chronologically by
   * chunkIndex so the model reads coherent narrative flow per source.
   */
  private groupChunksByDocument(
    chunks: RetrievedChunkRow[],
  ): RetrievedDocumentContext[] {
    const grouped = new Map<
      string,
      {
        filename: string;
        visibility: 'public' | 'private';
        topScore: number;
        excerpts: Map<number, RetrievedDocumentExcerpt>;
      }
    >();

    for (const chunk of chunks) {
      const key = `${chunk.documentId}:${chunk.filename}`;
      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          filename: chunk.filename,
          visibility: chunk.userId === null ? 'public' : 'private',
          topScore: chunk.combinedScore,
          excerpts: new Map(),
        };
        grouped.set(key, entry);
      } else if (chunk.combinedScore > entry.topScore) {
        entry.topScore = chunk.combinedScore;
      }

      if (!entry.excerpts.has(chunk.chunkIndex)) {
        entry.excerpts.set(chunk.chunkIndex, {
          chunkIndex: chunk.chunkIndex,
          content: chunk.content,
          relevanceScore: Number(chunk.combinedScore.toFixed(3)),
        });
      }
    }

    return Array.from(grouped.values())
      .sort((a, b) => b.topScore - a.topScore)
      .map((entry) => ({
        filename: entry.filename,
        visibility: entry.visibility,
        excerpts: Array.from(entry.excerpts.values()).sort(
          (a, b) => a.chunkIndex - b.chunkIndex,
        ),
      }));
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
