import { availableParallelism } from "node:os";
import { resolve } from "node:path";

export const embeddingConfig = {
  model: "Xenova/all-MiniLM-L6-v2",
  revision: "main",
  dtype: "q8",
  pooling: "mean",
  normalize: true,
  dimensions: 384,
} as const;

export interface Embedder {
  config: typeof embeddingConfig;
  maxTokens: number;
  countTokens(text: string): number;
  embed(texts: string[]): Promise<number[][]>;
  dispose(): Promise<void>;
}

export async function createLocalEmbedder(): Promise<Embedder> {
  const { env, pipeline } = await import("@huggingface/transformers");
  // v4 metadata probes use global settings rather than pipeline load options.
  // Set both so cached-model startup works without any network access.
  env.cacheDir = resolve(__dirname, "../.cache/models");
  env.allowRemoteModels = process.env.OFFLINE !== "1";
  const extractor = await pipeline("feature-extraction", embeddingConfig.model, {
    revision: embeddingConfig.revision,
    cache_dir: env.cacheDir,
    local_files_only: process.env.OFFLINE === "1",
    dtype: embeddingConfig.dtype,
    device: "cpu",
    session_options: { intraOpNumThreads: Math.min(4, availableParallelism()) },
  });
  const maxTokens = Math.min(256, Number(extractor.tokenizer.model_max_length) || 256);
  const countTokens = (text: string) => extractor.tokenizer.encode(text).length;

  return {
    config: embeddingConfig,
    maxTokens,
    countTokens,
    async embed(texts) {
      if (!texts.length) return [];
      if (texts.some((text) => !text.trim() || countTokens(text) > maxTokens)) {
        throw new Error(`Embedding input must contain text and fit within ${maxTokens} tokens.`);
      }
      const output = await extractor(texts, { pooling: "mean", normalize: true });
      return output.tolist() as number[][];
    },
    dispose: () => extractor.dispose(),
  };
}
