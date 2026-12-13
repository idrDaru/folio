import { ConfigService } from '@nestjs/config';
import { EmbeddingProvider } from '../ai.enums';
import {
  EmbeddingGoogleGeminiService,
  EmbeddingOllamaService,
  EmbeddingOpenAiService,
} from '../services';

export function embeddingServiceFactory(configService: ConfigService) {
  const configuredProvider = configService.get<string>('EMBEDDING_PROVIDER');
  const provider = Object.values(EmbeddingProvider).includes(
    configuredProvider as EmbeddingProvider,
  )
    ? configuredProvider
    : EmbeddingProvider.OLLAMA;

  if (provider === EmbeddingProvider.OPENAI) {
    return new EmbeddingOpenAiService(configService);
  } else if (provider === EmbeddingProvider.GEMINI) {
    return new EmbeddingGoogleGeminiService(configService);
  }

  return new EmbeddingOllamaService(configService);
}
