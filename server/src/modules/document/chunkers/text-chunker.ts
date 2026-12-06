import { Injectable } from "@nestjs/common";

@Injectable()
export class TextChunker {
  private readonly chunkSize = 1000;
  private readonly overlap = 200;

  split(text: string): string[] {
    const chunks: string[] = [];
    let start = 0;

    while (start < text.length) {
      const end = start + this.chunkSize;

      const chunk = text.slice(start, end).trim();

      if (chunk) {
        chunks.push(chunk);
      }

      start += this.chunkSize - this.overlap;
    }

    return chunks;
  }
}