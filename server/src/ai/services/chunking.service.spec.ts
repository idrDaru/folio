import { describe, expect, it } from '@jest/globals';
import { ChunkingService } from './chunking.service';

describe('Character chunking', () => {
  const service = new ChunkingService();

  it('normalizes whitespace, skips empty pages, and preserves page numbers', () => {
    expect(
      service.chunk({
        pages: [
          { num: 1, text: ' \n ' },
          { num: 2, text: '  Hello\n world  ' },
        ],
      }),
    ).toEqual([{ id: 1, page: 2, text: 'Hello world' }]);
  });

  it('splits at word boundaries within the character limit', () => {
    const chunks = service.chunk({
      pages: [{ num: 1, text: 'one two three four five' }],
      options: { maxCharacters: 10, overlapCharacters: 0 },
    });
    expect(chunks.map((chunk) => chunk.text)).toEqual([
      'one two',
      'three four',
      'five',
    ]);
  });

  it('keeps overlap while making progress even when overlap exceeds chunk size', () => {
    const chunks = service.chunk({
      pages: [{ num: 1, text: 'abcdefghijkl' }],
      options: { maxCharacters: 6, overlapCharacters: 120 },
    });
    expect(chunks.map((chunk) => chunk.text)).toEqual([
      'abcdef',
      'defghi',
      'ghijkl',
    ]);
  });

  it('preserves continuous Unicode text across small chunks', () => {
    const chunks = service.chunk({
      pages: [{ num: 1, text: '甲😀乙🌱丙' }],
      options: { maxCharacters: 2, overlapCharacters: 0 },
    });
    expect(chunks.map((chunk) => chunk.text)).toEqual(['甲😀', '乙🌱', '丙']);
  });

  it.each([
    { maxCharacters: 0, overlapCharacters: 0 },
    { maxCharacters: 1.5, overlapCharacters: 0 },
    { maxCharacters: 10, overlapCharacters: -1 },
  ])('rejects invalid options: %o', (options) => {
    expect(() => service.chunk({ pages: [], options })).toThrow();
  });
});
