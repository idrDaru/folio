import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PDFParse } from "pdf-parse";

export const defaultPdfPath = resolve(__dirname, "../sample/pdf.pdf");

export async function parsePdf(input: string | Uint8Array = defaultPdfPath) {
  const data = typeof input === "string" ? await readFile(input) : input;
  const pdfParser = new PDFParse({ data });
  try {
    return await pdfParser.getText({ pageJoiner: "" });
  } finally {
    await pdfParser.destroy();
  }
}
