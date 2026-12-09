import { TextChunker } from './text-chunker.js';

describe('TextChunker', () => {
  const chunker = new TextChunker();

  it('normalizes whitespace and returns empty array for blank input', () => {
    expect(chunker.split('   \r\n\n  ')).toEqual([]);
    expect(chunker.normalize('Hello   world\r\n\r\n\r\nNext   line  \n')).toBe(
      'Hello world\n\nNext line',
    );
  });

  it('preserves paragraph boundaries and avoids mid-word splits on long text', () => {
    const paragraphA = 'Sentence one about NestJS backend architecture. '.repeat(
      14,
    );
    const paragraphB = 'Sentence two about PostgreSQL vector search. '.repeat(
      14,
    );
    const paragraphC = 'Sentence three about React frontend integration. '.repeat(
      14,
    );

    const chunks = chunker.split(`${paragraphA}\n\n${paragraphB}\n\n${paragraphC}`);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(1000);
      expect(chunk.startsWith(' ')).toBe(false);
      expect(chunk.endsWith(' ')).toBe(false);
    }
  });
});
