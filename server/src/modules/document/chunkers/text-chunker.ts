import { Injectable } from '@nestjs/common';

@Injectable()
export class TextChunker {
  private readonly chunkSize = 1000;
  private readonly overlap = 150;

  /**
   * Normalizes raw extracted PDF text so line-wrapping artifacts and excessive
   * whitespace do not fragment sentences or waste chunk budget.
   */
  normalize(text: string): string {
    return text
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  /**
   * Splits text along natural boundaries (paragraphs, lines, sentences, words)
   * while preserving overlap so context is not lost at chunk edges.
   */
  split(text: string): string[] {
    const normalized = this.normalize(text);
    if (!normalized) {
      return [];
    }

    if (normalized.length <= this.chunkSize) {
      return [normalized];
    }

    const segments = this.splitIntoSegments(normalized);
    const chunks: string[] = [];
    let current = '';

    for (const segment of segments) {
      const candidate = current ? `${current}\n\n${segment}` : segment;

      if (candidate.length <= this.chunkSize) {
        current = candidate;
        continue;
      }

      if (current) {
        chunks.push(current);
        const tail = this.extractOverlapTail(current);
        current = tail ? `${tail}\n\n${segment}` : segment;
      } else {
        current = segment;
      }

      while (current.length > this.chunkSize) {
        const splitAt = this.findSplitPoint(current, this.chunkSize);
        const piece = current.slice(0, splitAt).trim();
        if (piece) {
          chunks.push(piece);
        }

        const nextStart = Math.max(0, splitAt - this.overlap);
        const remainder = current.slice(nextStart).trim();
        if (remainder.length >= current.length) {
          // Guard against zero progress on pathological unbroken strings.
          const hardRemainder = current.slice(splitAt).trim();
          current = hardRemainder;
        } else {
          current = remainder;
        }
      }
    }

    if (current.trim()) {
      chunks.push(current.trim());
    }

    return chunks;
  }

  private splitIntoSegments(text: string): string[] {
    const paragraphs = text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    const segments: string[] = [];

    for (const paragraph of paragraphs) {
      if (paragraph.length <= this.chunkSize) {
        segments.push(paragraph);
        continue;
      }

      // Split oversized paragraphs by sentence boundaries first.
      const sentences = paragraph
        .split(/(?<=[.!?])\s+(?=[A-Z0-9"'([\]])/)
        .map((s) => s.trim())
        .filter(Boolean);

      if (sentences.length > 1) {
        segments.push(...sentences);
      } else {
        segments.push(paragraph);
      }
    }

    return segments;
  }

  private extractOverlapTail(text: string): string {
    if (text.length <= this.overlap) {
      return text;
    }

    const slice = text.slice(text.length - this.overlap);
    const firstSpace = slice.indexOf(' ');
    if (firstSpace > 0 && firstSpace < slice.length - 1) {
      return slice.slice(firstSpace + 1).trim();
    }
    return slice.trim();
  }

  private findSplitPoint(text: string, maxLength: number): number {
    const window = text.slice(0, maxLength);
    const minAcceptable = Math.floor(maxLength * 0.5);

    const sentenceEnd = Math.max(
      window.lastIndexOf('. '),
      window.lastIndexOf('! '),
      window.lastIndexOf('? '),
      window.lastIndexOf('\n'),
    );
    if (sentenceEnd >= minAcceptable) {
      return sentenceEnd + 1;
    }

    const wordEnd = window.lastIndexOf(' ');
    if (wordEnd >= minAcceptable) {
      return wordEnd;
    }

    return maxLength;
  }
}
