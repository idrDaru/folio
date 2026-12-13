import { Injectable } from '@nestjs/common';
import {
  Chunk,
  IChunkPagesProps,
} from '../interfaces/chunking-service.interface';
import { defaultChunkOptions } from '../ai.constants';

@Injectable()
export class ChunkingService {
  async chunkPages({
    countTokens,
    pages,
    options = defaultChunkOptions,
  }: IChunkPagesProps): Promise<Chunk[]> {
    const { maxTokens, overlapCharacters } = options;
    if (!Number.isInteger(maxTokens) || maxTokens < 3) {
      throw new Error('maxTokens must be an integer of at least 3.');
    }
    if (!Number.isInteger(overlapCharacters) || overlapCharacters < 0) {
      throw new Error('overlapCharacters must be a non-negative integer.');
    }

    const chunks: Chunk[] = [];
    for (const page of pages) {
      const text = page.text.replace(/\s+/gu, ' ').trim();
      let start = 0;
      while (start < text.length) {
        // Bound candidate length to avoid tokenizing a whole long page for each chunk.
        let low = start + 1;
        let high = Math.min(text.length, start + maxTokens * 16);
        let end = start;
        while (low <= high) {
          const middle = Math.floor((low + high) / 2);
          if (countTokens(text.slice(start, middle)) <= maxTokens) {
            end = middle;
            low = middle + 1;
          } else {
            high = middle - 1;
          }
        }
        if (end === start)
          throw new Error(
            `Cannot fit text from page ${page.num} in the token limit.`,
          );

        // Prefer a word boundary; continuous text can still be split safely.
        if (end < text.length && text[end] !== ' ') {
          const boundary = text.lastIndexOf(' ', end - 1);
          if (boundary > start) end = boundary;
        }
        let content = text.slice(start, end).trim();
        while (content && countTokens(content) > maxTokens) {
          content = text.slice(start, --end).trim();
        }
        if (!content)
          throw new Error(
            `Cannot fit text from page ${page.num} in the token limit.`,
          );
        chunks.push({
          id: chunks.length + 1,
          page: page.num,
          text: content,
          tokenCount: countTokens(content),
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
