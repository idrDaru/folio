import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Ollama } from 'ollama';
import {
  IEmbedContent,
  IEmbedContentProps,
  IEmbeddingService,
} from '../interfaces/embedding-service.interface';

@Injectable()
export class EmbeddingOllamaService
  extends Ollama
  implements IEmbeddingService
{
  private readonly defaultModel: string;
  constructor(config: ConfigService) {
    super({
      host: config.getOrThrow('OLLAMA_HOST'),
      headers: {
        Authorization: 'Bearer ' + config.getOrThrow('OLLAMA_API_KEY'),
      },
    });
    this.defaultModel = config.getOrThrow('OLLAMA_DEFAULT_MODEL');
  }

  async embedContent({
    input,
    model = this.defaultModel,
  }: IEmbedContentProps): Promise<IEmbedContent> {
    const embedding = await this.embed({ model, input });

    return { vector: embedding.embeddings };
  }
}
