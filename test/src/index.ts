import { resolve } from "node:path";
import { embeddingConfig } from "./embed";
import { defaultPdfPath } from "./parse-pdf";
import { defaultOutputPath, preprocessPdf } from "./preprocess";

async function main() {
  if (process.argv.includes("--help")) {
    console.log("Usage: npm start -- [input.pdf] [output.json]");
    console.log("Defaults: sample/pdf.pdf -> data/pdf.vectors.json");
    console.log("Environment: PDF_PATH, OUTPUT_PATH, OFFLINE=1 (cached model only)");
    return;
  }
  if (process.argv.length > 4) throw new Error("Usage: npm start -- [input.pdf] [output.json]");
  const pdfPath = process.argv[2] || process.env.PDF_PATH || defaultPdfPath;
  const outputPath = process.argv[3] || process.env.OUTPUT_PATH || defaultOutputPath;
  console.log(`Preprocessing ${resolve(pdfPath)}...`);
  console.log(`Local embedding model: ${embeddingConfig.model}`);
  console.log(process.env.OFFLINE === "1" ? "Using cached model files only." : "Model files are downloaded on first use and cached locally.");
  const document = await preprocessPdf({
    pdfPath,
    outputPath,
    onProgress: (done, total) => console.log(`Embedded ${done}/${total} chunks.`),
  });
  console.log(`Saved ${document.chunks.length} vectors (${document.embedding.dimensions} dimensions) from ${document.source.pages} pages to ${resolve(outputPath)}.`);
}

main().catch((error: unknown) => {
  console.error(`Preprocessing failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
