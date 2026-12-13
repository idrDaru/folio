const formats = [
  { extension: ".pdf", mime: "application/pdf", label: "PDF", kind: "pdf" },
  { extension: ".mp4", mime: "video/mp4", label: "MP4", kind: "video" },
  { extension: ".webm", mime: "video/webm", label: "WebM", kind: "video" },
  { extension: ".mov", mime: "video/quicktime", label: "MOV", kind: "video" },
] as const;

export const MAX_FILE_SIZE = 20 * 1024 * 1024;
export const DATASET_ACCEPT = formats
  .flatMap(({ extension, mime }) => [extension, mime])
  .join(",");

export function getDatasetFormat(name: string) {
  return formats.find(({ extension }) =>
    name.toLowerCase().endsWith(extension),
  );
}

export async function validateDatasetFile(file: File): Promise<string | null> {
  const format = getDatasetFormat(file.name);
  if (!format) return "only PDF, MP4, WebM, and MOV files are supported.";
  if (file.size > MAX_FILE_SIZE) return "exceeds the 20 MB limit.";
  const mime = file.type.toLowerCase();
  if (mime && mime !== "application/octet-stream" && mime !== format.mime) {
    return "the file type doesn’t match its extension.";
  }

  const header = new Uint8Array(await file.slice(0, 512).arrayBuffer());
  const text = new TextDecoder().decode(header);
  let valid: boolean;
  if (format.kind === "pdf") {
    valid = text.startsWith("%PDF-");
  } else if (format.extension === ".webm") {
    valid =
      header[0] === 0x1a &&
      header[1] === 0x45 &&
      header[2] === 0xdf &&
      header[3] === 0xa3 &&
      text.includes("webm");
  } else {
    const box = new TextDecoder().decode(header.slice(4, 8));
    valid =
      header.length >= 12 &&
      (box === "ftyp" ||
        (format.extension === ".mov" &&
          ["moov", "mdat", "wide", "free"].includes(box)));
  }
  return valid
    ? null
    : `this doesn’t appear to be a valid ${format.label} file.`;
}
