import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  IEmbedContent,
  IEmbedContentProps,
  IEmbeddingService,
} from '../interfaces/embedding-service.interface';
import { Ollama } from 'ollama';

@Injectable()
export class EmbeddingOllamaService
  extends Ollama
  implements IEmbeddingService
{
  private readonly defaultModel: string;
  constructor(readonly configService: ConfigService) {
    super({
      host: configService.getOrThrow('OLLAMA_HOST'),
      headers: {
        Authorization: 'Bearer ' + configService.getOrThrow('OLLAMA_API_KEY'),
      },
    });
    this.defaultModel = configService.getOrThrow('OLLAMA_DEFAULT_MODEL');
  }

  async embedContent({
    model = this.defaultModel,
    input,
  }: IEmbedContentProps): Promise<IEmbedContent> {
    const embeddings = await this.embed({ model, input });

    return { vector: embeddings.embeddings };
  }
}
