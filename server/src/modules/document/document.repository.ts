import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { Document } from '../../infrastructure/database/entities/document.entity.js';
import { AvailableDocument } from './types/availableDocument.types.js';

export type DocumentScope = 'all' | 'private' | 'public';

export interface SearchChunksOptions {
  queryText?: string;
  scope?: DocumentScope;
  filenames?: string[];
  limit?: number;
}

export interface RetrievedChunkRow {
  content: string;
  documentId: string;
  chunkIndex: number;
  filename: string;
  userId: string | null;
  similarity: number;
  keywordScore: number;
  combinedScore: number;
}

interface RawRetrievedChunkRow {
  content: string | null;
  documentId: string;
  chunkIndex: number | string;
  filename: string;
  userId: string | null;
  similarity: number | string;
  keywordScore: number | string;
  combinedScore: number | string;
}

interface SaveDocumentInput {
  userId: string | null;
  filename: string;
  mimeType: string;
  chunks: {
    chunk: string;
    embedding: number[];
  }[];
}

@Injectable()
export class DocumentRepository {
  constructor(
    private readonly dataSource: DataSource,

    @InjectRepository(Document)
    private readonly documentRepository: Repository<Document>,
  ) {}

  async saveDocument(input: SaveDocumentInput) {
    return this.dataSource.transaction(async (manager) => {
      const documentResult = await manager.query(
        `
        INSERT INTO "documents" ("filename", "mimeType", "userId")
        VALUES ($1, $2, $3)
        RETURNING "id"
        `,
        [input.filename, input.mimeType, input.userId],
      );

      const documentId = documentResult[0].id;

      if (input.chunks.length > 0) {
        // Bulk-insert document chunks in batches using PostgreSQL UNNEST
        // to avoid one-by-one INSERT round-trips per chunk.
        const BATCH_SIZE = 500;

        for (let start = 0; start < input.chunks.length; start += BATCH_SIZE) {
          const batch = input.chunks.slice(start, start + BATCH_SIZE);
          const chunkIndices = batch.map((_, offset) => start + offset);
          const contents = batch.map((item) => item.chunk);
          const embeddings = batch.map(
            (item) => `[${item.embedding.join(',')}]`,
            // Here, the purpose is to convert the embedding array (e.g., [0.12, 0.45, 0.67]) into a string in the format  [0.12,0.45,0.67] (with brackets).
            // We do this because PostgreSQL's pgvector column expects the embedding values in this vector format when inserting data.
          );

          await manager.query(
            `
            INSERT INTO "document_chunks"
              ("documentId", "chunkIndex", "content", "embedding")
            SELECT
              $1::uuid,
              t.chunk_index,
              t.content,
              t.embedding
            FROM UNNEST($2::int4[], $3::text[], $4::vector[])
              AS t(chunk_index, content, embedding)
            `,
            [documentId, chunkIndices, contents, embeddings],
          );
        }
      }

      return {
        id: documentId,
        documentId,
        filename: input.filename,
        totalChunks: input.chunks.length,
      };
    });
  }

  async searchSimilarChunks(
    embedding: number[],
    userId: string,
    options: SearchChunksOptions = {},
  ): Promise<RetrievedChunkRow[]> {
    const vector = `[${embedding.join(',')}]`;
    const scope = options.scope ?? 'all';
    const limit = Math.min(Math.max(options.limit ?? 24, 1), 40);
    const queryText = options.queryText?.trim() ?? '';
    const filenames = (options.filenames ?? [])
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean);

    const params: unknown[] = [vector];
    const whereClauses: string[] = ['dc."embedding" IS NOT NULL'];

    if (scope === 'private') {
      params.push(userId);
      whereClauses.push(`d."userId" = $${params.length}::uuid`);
    } else if (scope === 'public') {
      whereClauses.push('d."userId" IS NULL');
    } else {
      params.push(userId);
      whereClauses.push(
        `(d."userId" = $${params.length}::uuid OR d."userId" IS NULL)`,
      );
    }

    if (filenames.length > 0) {
      params.push(filenames);
      whereClauses.push(`LOWER(d."filename") = ANY($${params.length}::text[])`);
    }

    let keywordScoreExpr = '0::float8';
    if (queryText.length > 0) {
      params.push(queryText);
      const queryParam = `$${params.length}`;
      keywordScoreExpr = `COALESCE(
        ts_rank_cd(
          to_tsvector('english', dc."content" || ' ' || d."filename"),
          plainto_tsquery('english', ${queryParam})
        ),
        0
      )::float8`;
    }

    params.push(limit);
    const limitParam = `$${params.length}`;

    const rows: RawRetrievedChunkRow[] = await this.dataSource.query(
      `
      WITH scored AS (
        SELECT
          dc."content",
          dc."documentId",
          dc."chunkIndex",
          d."filename",
          d."userId",
          (1 - (dc."embedding" <=> $1::vector))::float8 AS similarity,
          ${keywordScoreExpr} AS "keywordScore"
        FROM "document_chunks" dc
        INNER JOIN "documents" d
          ON d."id" = dc."documentId"
        WHERE ${whereClauses.join(' AND ')}
      )
      SELECT
        "content",
        "documentId",
        "chunkIndex",
        "filename",
        "userId",
        similarity,
        "keywordScore",
        (similarity + 0.15 * LEAST("keywordScore", 1.0))::float8 AS "combinedScore"
      FROM scored
      ORDER BY "combinedScore" DESC, similarity DESC
      LIMIT ${limitParam}
      `,
      params,
    );

    return rows.map((row) => ({
      content: row.content ?? '',
      documentId: row.documentId ?? '',
      chunkIndex: Number(row.chunkIndex ?? 0),
      filename: row.filename ?? '',
      userId: row.userId,
      similarity: Number(row.similarity ?? 0),
      keywordScore: Number(row.keywordScore ?? 0),
      combinedScore: Number(row.combinedScore ?? row.similarity ?? 0),
    }));
  }

  async findUserDocuments(
    userId: string,
  ): Promise<{ id: string; filename: string }[]> {
    return this.documentRepository.find({
      where: {
        userId,
      },
      select: {
        id: true,
        filename: true,
      },
      order: {
        createdAt: 'DESC',
      },
    });
  }

  async deleteUserDocument(
    documentId: string,
    userId: string,
  ): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Document);

      const result = await repository.delete({
        id: documentId,
        userId,
      });

      return (result.affected ?? 0) > 0;
    });
  }

  async findAvailableDocumentNames(
    userId: string,
  ): Promise<AvailableDocument[]> {
    const documents = await this.documentRepository.find({
      where: [{ userId }, { userId: IsNull() }],
      select: {
        filename: true,
        userId: true,
      },
      order: {
        createdAt: 'DESC',
      },
      take: 30,
    });

    return documents.map((document) => ({
      filename: document.filename,
      visibility: document.userId === null ? 'public' : 'private',
    }));
  }
}
