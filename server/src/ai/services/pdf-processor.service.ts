import { Inject, Injectable } from '@nestjs/common';
import { ChunkingService } from './chunking.service';
import { ExtractionService } from './extraction.service';
import { EMBEDDING_SERVICE_TOKEN } from '../ai.constants';
import type { IEmbeddingService } from '../interfaces/embedding-service.interface';
import { IProcessPdfProps } from '../interfaces/pdf-processor-service.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { randomUUID } from 'node:crypto';

@Injectable()
export class PdfProcessorService {
  constructor(
    private readonly extractionService: ExtractionService,
    private readonly chunkingService: ChunkingService,
    @Inject(EMBEDDING_SERVICE_TOKEN)
    private readonly embeddingService: IEmbeddingService,
    private readonly prisma: PrismaService,
  ) {}

  async processPdf({ src, datasetId }: IProcessPdfProps) {
    const extracted = await this.extractionService.extract({ src });

    if (!extracted?.pages.some((page) => page.text.trim())) {
      throw new Error('');
    }

    const chunks = this.chunkingService.chunk({
      pages: extracted.pages,
    });

    const sortedChunks = chunks.sort((a, b) => a.page - b.page);
    if (sortedChunks.length === 0) return;

    const embeddings = await this.embeddingService.embedContent({
      input: sortedChunks.map((chunk) => chunk.text),
    });
    if (embeddings.vector.length !== sortedChunks.length) {
      throw new Error('Expected one embedding vector per chunk.');
    }

    const res = sortedChunks.map((chunk, i) => {
      const embedding = embeddings.vector[i];

      return {
        chunkIndex: i,
        datasetId: datasetId,
        text: chunk.text,
        embedding,
      };
    });

    const dimensions = embeddings.vector[0].length;
    const values = res.map((chunk) => {
      if (
        dimensions === 0 ||
        chunk.embedding.length !== dimensions ||
        !chunk.embedding.every(Number.isFinite)
      ) {
        throw new Error(
          'Embedding vectors must have consistent dimensions and finite values.',
        );
      }
      const vector = `[${chunk.embedding.join(',')}]`;
      return Prisma.sql`(${randomUUID()}, CURRENT_TIMESTAMP, ${chunk.chunkIndex}, ${chunk.datasetId}::uuid, ${chunk.text}, ${vector}::vector)`;
    });

    await this.prisma.$executeRaw`
      INSERT INTO public."DatasetChunk"
        ("id", "updatedAt", "chunkIndex", "datasetId", "text", "embedding")
      VALUES ${Prisma.join(values)}
    `;
  }
}
