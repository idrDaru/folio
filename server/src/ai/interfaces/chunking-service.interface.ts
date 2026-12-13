export interface ChunkOptions {
  maxTokens: number;
  overlapCharacters: number;
}

export interface IChunkPagesProps {
  pages: Array<{ num: number; text: string }>;
  countTokens: (text: string) => number;
  options?: ChunkOptions;
}

export interface Chunk {
  id: number;
  page: number;
  text: string;
  tokenCount: number;
}
