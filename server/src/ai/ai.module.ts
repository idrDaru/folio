import { Module } from '@nestjs/common';
import {
  ChunkingService,
  DatasetProcessorService,
  ExtractionService,
  PdfProcessorService,
  RetrievalService,
} from './services';
import { DatasetEventListener } from './listeners';
import { EMBEDDING_SERVICE_TOKEN } from './ai.constants';
import { ConfigService } from '@nestjs/config';
import { embeddingServiceFactory } from './factories';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [
    ExtractionService,
    ChunkingService,
    RetrievalService,
    DatasetEventListener,
    DatasetProcessorService,
    PdfProcessorService,
    {
      provide: EMBEDDING_SERVICE_TOKEN,
      inject: [ConfigService],
      useFactory: embeddingServiceFactory,
    },
  ],
  exports: [EMBEDDING_SERVICE_TOKEN],
})
export class AiModule {}
