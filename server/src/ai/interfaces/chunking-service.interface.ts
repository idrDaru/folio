export interface ChunkOptions {
  maxCharacters: number;
  overlapCharacters: number;
}

export interface IChunkProps {
  pages: Array<{ num: number; text: string }>;
  options?: ChunkOptions;
}

export interface Chunk {
  id: number;
  page: number;
  text: string;
}
