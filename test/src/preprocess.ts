import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { Chunk, ChunkOptions, chunkPages, defaultChunkOptions } from "./chunk";
import { createLocalEmbedder, Embedder } from "./embed";
import { defaultPdfPath, parsePdf } from "./parse-pdf";

export const defaultOutputPath = resolve(__dirname, "../data/pdf.vectors.json");

export interface VectorDocument {
  version: 1;
  createdAt: string;
  source: { path: string; sha256: string; pages: number };
  embedding: Embedder["config"];
  chunking: ChunkOptions;
  chunks: Array<Chunk & { vector: number[] }>;
}

interface PreprocessOptions {
  pdfPath?: string;
  outputPath?: string;
  createEmbedder?: () => Promise<Embedder>;
  onProgress?: (completed: number, total: number) => void;
}

export async function preprocessPdf(options: PreprocessOptions = {}): Promise<VectorDocument> {
  const sourcePath = resolve(options.pdfPath || defaultPdfPath);
  const outputPath = resolve(options.outputPath || defaultOutputPath);
  if (sourcePath === outputPath) throw new Error("Output path must be different from the source PDF.");
  const bytes = await readFile(sourcePath);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const pdf = await parsePdf(bytes);
  if (!pdf.pages.some((page) => page.text.trim())) {
    throw new Error("The PDF has no extractable text. Scanned documents require OCR first.");
  }

  const embedder = await (options.createEmbedder ?? createLocalEmbedder)();
  try {
    const chunking = { ...defaultChunkOptions, maxTokens: Math.min(defaultChunkOptions.maxTokens, embedder.maxTokens) };
    const chunks = chunkPages(pdf.pages, embedder.countTokens, chunking);
    const embedded: VectorDocument["chunks"] = [];
    for (let start = 0; start < chunks.length; start += 8) {
      const batch = chunks.slice(start, start + 8);
      const vectors = await embedder.embed(batch.map((chunk) => chunk.text));
      if (vectors.length !== batch.length) throw new Error("Embedding model returned an unexpected number of vectors.");
      for (const [index, chunk] of batch.entries()) {
        const vector = vectors[index];
        if (vector.length !== embedder.config.dimensions || vector.some((value) => !Number.isFinite(value)) || !vector.some((value) => value !== 0)) {
          throw new Error(`Embedding model returned an invalid vector for chunk ${chunk.id}.`);
        }
        embedded.push({ ...chunk, vector });
      }
      options.onProgress?.(embedded.length, chunks.length);
    }

    const document: VectorDocument = {
      version: 1,
      createdAt: new Date().toISOString(),
      source: { path: sourcePath, sha256, pages: pdf.total },
      embedding: embedder.config,
      chunking,
      chunks: embedded,
    };
    await mkdir(dirname(outputPath), { recursive: true });
    const temporaryPath = `${outputPath}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporaryPath, JSON.stringify(document, null, 2) + "\n", { flag: "wx" });
      await rename(temporaryPath, outputPath);
    } finally {
      await rm(temporaryPath, { force: true });
    }
    return document;
  } finally {
    await embedder.dispose();
  }
}
