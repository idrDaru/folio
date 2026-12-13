import { ChunkOptions } from './interfaces/chunking-service.interface';

export const defaultChunkOptions: ChunkOptions = {
  maxTokens: 200,
  overlapCharacters: 120,
};

export const EMBEDDING_SERVICE_TOKEN = Symbol('EMBEDDING_SERVICE_TOKEN');
