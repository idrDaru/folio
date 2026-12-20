import { ChunkOptions } from './interfaces/chunking-service.interface';

export const defaultChunkOptions: ChunkOptions = {
  maxCharacters: 1000,
  overlapCharacters: 120,
};

export const EMBEDDING_SERVICE_TOKEN = Symbol('EMBEDDING_SERVICE_TOKEN');
