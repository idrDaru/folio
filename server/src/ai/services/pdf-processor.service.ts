import { Inject, Injectable } from '@nestjs/common';
import { ChunkingService } from './chunking.service';
import { ExtractionService } from './extraction.service';
import { defaultChunkOptions, EMBEDDING_SERVICE_TOKEN } from '../ai.constants';
import type { IEmbeddingService } from '../interfaces/embedding-service.interface';
import { IProcessPdfProps } from '../interfaces/pdf-processor-service.interface';

@Injectable()
export class PdfProcessorService {
  constructor(
    private readonly extractionService: ExtractionService,
    private readonly chunkingService: ChunkingService,
    @Inject(EMBEDDING_SERVICE_TOKEN)
    private readonly embeddingService: IEmbeddingService,
  ) {}

  async processPdf({ src }: IProcessPdfProps) {
    const extracted = await this.extractionService.extract({ src });

    if (!extracted?.pages.some((page) => page.text.trim())) {
      throw new Error('');
    }

    const chunks = await this.chunkingService.chunkPages({
      pages: extracted.pages,
      options: {
        ...defaultChunkOptions,
        maxTokens: Math.min(defaultChunkOptions.maxTokens),
      },
      countTokens(text) {
        return 0;
      },
    });

    const embeddings = await this.embeddingService.embedContent({
      input: chunks.map((chunk) => chunk.text),
    });
  }
}
