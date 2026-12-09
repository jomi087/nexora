import { vi } from 'vitest';
import { DocumentService } from './document.service.js';
import type { RetrievedChunkRow } from './document.repository.js';

describe('DocumentService', () => {
  const makeService = (rows: RetrievedChunkRow[]) => {
    const embeddingService = {
      generateEmbedding: vi.fn().mockResolvedValue([0.1, 0.2, 0.3]),
      generateEmbeddings: vi.fn(),
    };
    const documentRepository = {
      searchSimilarChunks: vi.fn().mockResolvedValue(rows),
      saveDocument: vi.fn(),
      findUserDocuments: vi.fn(),
      deleteUserDocument: vi.fn(),
      findAvailableDocumentNames: vi.fn(),
    };

    const service = new DocumentService(
      {} as never,
      {} as never,
      embeddingService as never,
      documentRepository as never,
    );

    return { service, embeddingService, documentRepository };
  };

  it('filters out low-relevance noise when keyword score is zero', async () => {
    const { service } = makeService([
      {
        content: 'Unrelated terms chunk',
        documentId: 'doc-1',
        chunkIndex: 0,
        filename: 'terms.pdf',
        userId: null,
        similarity: 0.12,
        keywordScore: 0,
        combinedScore: 0.12,
      },
    ]);

    const result = await service.retrieveRelevantChunks(
      'What projects did I build?',
      'user-1',
    );

    expect(result).toEqual([]);
  });

  it('balances chunks across multiple documents and orders excerpts by chunkIndex', async () => {
    const rows: RetrievedChunkRow[] = [
      {
        content: 'Project A architecture',
        documentId: 'doc-proj',
        chunkIndex: 4,
        filename: 'projects.pdf',
        userId: 'user-1',
        similarity: 0.88,
        keywordScore: 0.2,
        combinedScore: 0.91,
      },
      {
        content: 'Project A overview',
        documentId: 'doc-proj',
        chunkIndex: 1,
        filename: 'projects.pdf',
        userId: 'user-1',
        similarity: 0.85,
        keywordScore: 0.1,
        combinedScore: 0.865,
      },
      {
        content: 'Project A outcomes',
        documentId: 'doc-proj',
        chunkIndex: 6,
        filename: 'projects.pdf',
        userId: 'user-1',
        similarity: 0.82,
        keywordScore: 0,
        combinedScore: 0.82,
      },
      {
        content: 'Resume backend engineer role',
        documentId: 'doc-resume',
        chunkIndex: 2,
        filename: 'resume.pdf',
        userId: 'user-1',
        similarity: 0.78,
        keywordScore: 0.2,
        combinedScore: 0.81,
      },
      {
        content: 'Resume skills: TypeScript, NestJS',
        documentId: 'doc-resume',
        chunkIndex: 0,
        filename: 'resume.pdf',
        userId: 'user-1',
        similarity: 0.74,
        keywordScore: 0.1,
        combinedScore: 0.755,
      },
    ];

    const { service, documentRepository } = makeService(rows);

    const result = await service.retrieveRelevantChunks(
      'How does my resume connect to Project A?',
      'user-1',
      { scope: 'private', limit: 4 },
    );

    expect(documentRepository.searchSimilarChunks).toHaveBeenCalledWith(
      [0.1, 0.2, 0.3],
      'user-1',
      expect.objectContaining({
        scope: 'private',
        queryText: 'How does my resume connect to Project A?',
      }),
    );

    expect(result).toHaveLength(2);
    expect(result[0].filename).toBe('projects.pdf');
    expect(result[0].visibility).toBe('private');
    expect(result[0].excerpts.map((e) => e.chunkIndex)).toEqual([1, 4]);

    expect(result[1].filename).toBe('resume.pdf');
    expect(result[1].excerpts.map((e) => e.chunkIndex)).toEqual([0, 2]);
  });
});
