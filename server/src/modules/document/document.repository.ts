import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { Document } from '../../infrastructure/database/entities/document.entity.js';
import { AvailableDocument } from './types/availableDocument.types.js';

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

  async searchSimilarChunks(embedding: number[], userId: string, limit = 10) {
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

  async findAvailableDocumentNames(userId: string): Promise<AvailableDocument[]> {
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
