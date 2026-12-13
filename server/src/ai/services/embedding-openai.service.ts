import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import {
  IEmbedContent,
  IEmbedContentProps,
  IEmbeddingService,
} from '../interfaces/embedding-service.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class EmbeddingOpenAiService
  extends OpenAI
  implements IEmbeddingService
{
  private readonly defaultModel: string;

  constructor(readonly configService: ConfigService) {
    super({ apiKey: configService.getOrThrow('OPENAI_API_KEY') });
    this.defaultModel = configService.getOrThrow(
      'OPENAI_EMBEDDING_DEFAULT_MODEL',
    );
  }

  async embedContent({
    model = this.defaultModel,
  }: IEmbedContentProps): Promise<IEmbedContent> {
    const embeddings = await this.embeddings.create({
      model,
      input: [''],
      encoding_format: 'float',
    });

    return { vector: [] };
  }
}
