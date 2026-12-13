import { Module } from '@nestjs/common';
import {
  ChunkingService,
  ExtractionService,
  RetrievalService,
} from './services';
import { DatasetEventListener } from './listeners';
import { EMBEDDING_SERVICE_TOKEN } from './ai.constants';
import { ConfigService } from '@nestjs/config';
import { embeddingServiceFactory } from './factories';

@Module({
  providers: [
    ExtractionService,
    ChunkingService,
    RetrievalService,
    DatasetEventListener,
    {
      provide: EMBEDDING_SERVICE_TOKEN,
      inject: [ConfigService],
      useFactory: embeddingServiceFactory,
    },
  ],
})
export class AiModule {}
