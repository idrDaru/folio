import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { chunkPages } from "./chunk";
import { Embedder, embeddingConfig } from "./embed";
import { defaultPdfPath } from "./parse-pdf";
import { preprocessPdf, VectorDocument } from "./preprocess";

const countTokens = (text: string) => text.length + 2;

test("chunking retains page metadata, overlap and document content within the token limit", () => {
  const text = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda";
  const chunks = chunkPages([{ num: 4, text }, { num: 5, text: "  " }], countTokens, {
    maxTokens: 30, overlapCharacters: 12,
  });
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.page === 4 && chunk.tokenCount <= 30));
  for (const word of text.split(" ")) assert.ok(chunks.some((chunk) => chunk.text.split(" ").includes(word)), word);
  assert.equal(chunks[0].id, 1);
  assert.equal(chunks.at(-1)?.id, chunks.length);
  assert.ok(chunks[0].text.split(" ").some((word) => chunks[1].text.split(" ").includes(word)));
});

test("continuous text and large overlap still make progress without losing content", () => {
  const chunks = chunkPages([{ num: 1, text: "abcdefghijklmnopqrstuvwxyz" }], countTokens, {
    maxTokens: 10, overlapCharacters: 500,
  });
  assert.ok(chunks.length > 1 && chunks.length < 26);
  assert.ok(chunks.every((chunk) => chunk.tokenCount <= 10 && chunk.text.length > 0));
  for (const character of "abcdefghijklmnopqrstuvwxyz") assert.ok(chunks.some((chunk) => chunk.text.includes(character)));
});

test("chunking rejects invalid limits and skips empty pages", () => {
  assert.deepEqual(chunkPages([{ num: 1, text: "\n " }], countTokens), []);
  assert.throws(() => chunkPages([], countTokens, { maxTokens: 0, overlapCharacters: 0 }), /maxTokens/);
  assert.throws(() => chunkPages([], countTokens, { maxTokens: 20, overlapCharacters: -1 }), /overlap/);
});

function fakeEmbedder(): Embedder {
  return {
    config: embeddingConfig,
    maxTokens: 256,
    countTokens,
    embed: async (texts) => texts.map(() => [1, ...Array<number>(383).fill(0)]),
    dispose: async () => {},
  };
}

test("preprocessing saves vectors, text, source hash and model metadata in batches", async () => {
  const directory = await mkdtemp(join(tmpdir(), "rag-preprocess-"));
  const outputPath = join(directory, "nested", "vectors.json");
  const batches: number[] = [];
  let disposed = false;
  const embedder = fakeEmbedder();
  const embed = embedder.embed;
  embedder.embed = async (texts) => { batches.push(texts.length); return embed(texts); };
  embedder.dispose = async () => { disposed = true; };
  try {
    const result = await preprocessPdf({ outputPath, createEmbedder: async () => embedder });
    const saved: VectorDocument = JSON.parse(await readFile(outputPath, "utf8"));
    assert.deepEqual(saved, result);
    assert.ok(saved.chunks.length > 0);
    assert.equal(saved.source.sha256, createHash("sha256").update(await readFile(defaultPdfPath)).digest("hex"));
    assert.equal(saved.embedding.model, embeddingConfig.model);
    assert.equal(saved.embedding.dimensions, 384);
    assert.ok(saved.chunks.every((chunk) => chunk.text && chunk.page > 0 && chunk.vector.length === 384));
    assert.equal(batches.reduce((sum, size) => sum + size, 0), saved.chunks.length);
    assert.ok(batches.every((size) => size <= 8));
    assert.ok(disposed);
    assert.deepEqual(await readdir(join(directory, "nested")), ["vectors.json"]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("embedding failure preserves the previous output and disposes the model", async () => {
  const directory = await mkdtemp(join(tmpdir(), "rag-failure-"));
  const outputPath = join(directory, "vectors.json");
  let disposed = false;
  const embedder = fakeEmbedder();
  embedder.embed = async (texts) => texts.map(() => Array<number>(384).fill(Number.NaN));
  embedder.dispose = async () => { disposed = true; };
  try {
    await writeFile(outputPath, "previous output");
    await assert.rejects(preprocessPdf({ outputPath, createEmbedder: async () => embedder }), /invalid vector/);
    assert.equal(await readFile(outputPath, "utf8"), "previous output");
    assert.ok(disposed);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("missing source and source/output collisions fail before loading a model", async () => {
  const createEmbedder = async (): Promise<Embedder> => { throw new Error("model should not load"); };
  await assert.rejects(preprocessPdf({ pdfPath: "sample/missing.pdf", createEmbedder }), /ENOENT/);
  await assert.rejects(preprocessPdf({ outputPath: defaultPdfPath, createEmbedder }), /different from/);
});
