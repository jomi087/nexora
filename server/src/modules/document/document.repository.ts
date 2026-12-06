import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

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
  constructor(private readonly dataSource: DataSource) {}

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

      for (const [index, item] of input.chunks.entries()) {
        const vector = `[${item.embedding.join(',')}]`;

        await manager.query(
          `
          INSERT INTO "document_chunks"
            ("documentId", "chunkIndex", "content", "embedding")
          VALUES ($1::uuid, $2, $3, $4::vector)
          `,
          [documentId, index, item.chunk, vector],
        );
      }

      return {
        id: documentId,
        documentId,
        filename: input.filename,
        totalChunks: input.chunks.length,
      };
    });
  }

  async searchSimilarChunks(embedding: number[], userId: string, limit = 5) {
    const vector = `[${embedding.join(',')}]`;

    return this.dataSource.query(
      `
      SELECT
        dc."content",
        dc."documentId",
        dc."chunkIndex",
        d."filename",
        d."userId",
        1 - (dc."embedding" <=> $1::vector) AS similarity
      FROM "document_chunks" dc
      INNER JOIN "documents" d
        ON d."id" = dc."documentId"
      WHERE
        dc."embedding" IS NOT NULL
        AND (
          d."userId" = $2::uuid
          OR d."userId" IS NULL
        )
      ORDER BY dc."embedding" <=> $1::vector
      LIMIT $3
      `,
      [vector, userId, limit],
    );
  }

  async findUserDocuments(
    userId: string,
  ): Promise<{ id: string; filename: string }[]> {
    return this.dataSource.query(
      `
      SELECT "id", "filename"
      FROM "documents"
      WHERE "userId" = $1::uuid
      ORDER BY "createdAt" DESC
      `,
      [userId],
    );
  }

  async deleteUserDocument(documentId: string, userId: string): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const existing = await manager.query(
        `
        SELECT "id"
        FROM "documents"
        WHERE "id" = $1::uuid AND "userId" = $2::uuid
        `,
        [documentId, userId],
      );

      if (existing.length === 0) {
        return false;
      }

      await manager.query(
        `
        DELETE FROM "document_chunks"
        WHERE "documentId" = $1::uuid
        `,
        [documentId],
      );

      await manager.query(
        `
        DELETE FROM "documents"
        WHERE "id" = $1::uuid AND "userId" = $2::uuid
        `,
        [documentId, userId],
      );

      return true;
    });
  }
}
