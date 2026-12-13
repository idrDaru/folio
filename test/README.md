# rag-ts

PDF preprocessing for later retrieval: **PDF → page text → overlapping chunks →
local semantic embeddings → JSON file**. No database or API key is required.

Use Node.js 24 (see `.nvmrc`).

```sh
npm install
npm start
```

`npm start` processes `sample/pdf.pdf`, saves `data/pdf.vectors.json`, then exits.
It does not start a question-answering session. Rerunning regenerates the output;
the existing file is replaced only after processing completes successfully.

The first run downloads the public `Xenova/all-MiniLM-L6-v2` model into
`.cache/models/`. Text embedding runs locally on the CPU. After the model has been
cached, prohibit model downloads with:

```sh
OFFLINE=1 npm start
```

To process a different PDF or choose the output file:

```sh
npm start -- /path/document.pdf /path/document.vectors.json
# Or use environment variables:
PDF_PATH=/path/document.pdf OUTPUT_PATH=/path/document.vectors.json npm start
```

The output contains the source path, SHA-256 hash, page count, model settings,
chunking settings, and chunks with `id`, `page`, `text`, `tokenCount`, and `vector`.
Each vector has 384 numbers, produced using quantized (`q8`) model weights, mean
pooling and L2 normalization. Vectors are saved as floating-point JSON numbers.

Chunks stay within their source page. Whitespace is normalized, and chunks target
at most 200 model tokens (including special tokens) with up to 120 characters of
overlap. The model's tokenizer checks each chunk to avoid silent truncation.
Embedding runs in batches of eight.

For later retrieval, load the JSON and embed the question with the **same model,
revision, dtype, pooling and normalization** (`createLocalEmbedder()` in
`src/embed.ts`). Compare the question vector with the saved vectors using cosine
similarity; these normalized vectors also support dot product. Return the text
and page numbers of the highest scoring chunks as context for a generation model.
Retrieval and generation are separate future steps.

`preprocessPdf({ pdfPath?, outputPath? })` in `src/preprocess.ts` exposes the
preprocessing pipeline for reuse. Generated vectors and model caches are ignored
by Git.

The bundled PDF contains repeated test text. Scanned PDFs need OCR first, and the
sample video is not processed.

Tests use a fake embedder to check chunking, persistence and failure handling
without downloading model files:

```sh
npm test
npm run typecheck
```
