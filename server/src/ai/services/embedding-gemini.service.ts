import { GoogleGenAI } from '@google/genai';
import { Injectable } from '@nestjs/common';
import {
  IEmbedContent,
  IEmbedContentProps,
  IEmbeddingService,
} from '../interfaces/embedding-service.interface';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class EmbeddingGoogleGeminiService
  extends GoogleGenAI
  implements IEmbeddingService
{
  private readonly defaultModel: string;

  constructor(readonly configService: ConfigService) {
    super({ apiKey: configService.getOrThrow('GOOGLE_GEMINI_API_KEY') });
    this.defaultModel = configService.getOrThrow(
      'GOOGLE_GEMINI_EMBEDDING_DEFAULT_MODEL',
    );
  }

  async embedContent({
    model = this.defaultModel,
  }: IEmbedContentProps): Promise<IEmbedContent> {
    await this.models.embedContent({ model, contents: '' });
    return { vector: [] };
  }
}
