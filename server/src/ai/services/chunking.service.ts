import { Injectable } from '@nestjs/common';
import { Chunk, IChunkProps } from '../interfaces/chunking-service.interface';
import { defaultChunkOptions } from '../ai.constants';

@Injectable()
export class ChunkingService {
  chunk({ pages, options = defaultChunkOptions }: IChunkProps): Chunk[] {
    const { maxCharacters, overlapCharacters } = options;
    if (!Number.isInteger(maxCharacters) || maxCharacters < 1) {
      throw new Error('maxCharacters must be a positive integer.');
    }
    if (!Number.isInteger(overlapCharacters) || overlapCharacters < 0) {
      throw new Error('overlapCharacters must be a non-negative integer.');
    }

    const chunks: Chunk[] = [];
    for (const page of pages) {
      // Count Unicode characters without splitting surrogate pairs.
      const text = Array.from(page.text.replace(/\s+/gu, ' ').trim());
      let start = 0;
      while (start < text.length) {
        let end = Math.min(text.length, start + maxCharacters);

        // Prefer a word boundary; continuous text can still be split safely.
        if (end < text.length && text[end] !== ' ') {
          const boundary = text.lastIndexOf(' ', end - 1);
          if (boundary > start) end = boundary;
        }
        const content = text.slice(start, end).join('').trim();
        chunks.push({
          id: chunks.length + 1,
          page: page.num,
          text: content,
        });
        if (end === text.length) break;

        // Never let overlap prevent forward progress, even with very small chunks.
        const overlap = Math.min(
          overlapCharacters,
          Math.floor((end - start) / 2),
        );
        let nextStart = end - overlap;
        const boundary = text.indexOf(' ', nextStart);
        if (boundary >= nextStart && boundary < end) nextStart = boundary + 1;
        start = nextStart;
        while (text[start] === ' ') start++;
      }
    }
    return chunks;
  }
}
