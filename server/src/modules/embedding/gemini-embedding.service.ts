import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';

@Injectable()
export class GeminiEmbeddingService {
  private readonly logger = new Logger(GeminiEmbeddingService.name);
  private readonly ai: GoogleGenAI;

  // cspell:disable-next-line
  private readonly model: string;

  constructor(private readonly configService: ConfigService) {
    this.ai = new GoogleGenAI({
      apiKey: this.configService.getOrThrow<string>('GEMINI_API_KEY'),
    });
    this.model = this.configService.getOrThrow<string>('GEMINI_MODEL');
  }

  // For converting document chunks into vectors during upload.
  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    try {
      const response = await this.ai.models.embedContent({
        model: this.model,
        contents: texts,
      });

      return (
        response.embeddings?.map((embedding) => embedding.values ?? []) ?? []
      );
    } catch (error) {
      this.logger.error('Failed to generate document embeddings', error);
      throw new InternalServerErrorException('Failed to generate embeddings');
    }
  }

  // For converting the user's question into a vector during retrieval.
  async generateEmbedding(text: string): Promise<number[]> {
    try {
      const response = await this.ai.models.embedContent({
        model: this.model,
        contents: text,
      });

      const embedding = response.embeddings?.[0]?.values;

      if (!embedding) {
        throw new Error('Embedding not returned');
      }

      return embedding;
    } catch (error) {
      this.logger.error('Failed to generate query embedding', error);
      throw new InternalServerErrorException('Failed to generate embedding');
    }
  }
}
