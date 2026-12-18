import { getDatasetFormat, validateDatasetFile } from "./dataset-files";
import { datasetUrl } from "./dataset-url";

// Must match DatasetChunkSize in server/src/datasets/dataset.constants.ts.
export const DATASET_PART_SIZE = 10 * 1024 * 1024;
export type UploadProgress = {
  stage: "preparing" | "uploading" | "completing";
  uploadedBytes: number;
  totalBytes: number;
};

async function post(action: string, body: unknown, signal?: AbortSignal) {
  const response = await fetch(datasetUrl(`/multipart/${action}`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(60000)])
      : AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(
      typeof error?.message === "string"
        ? error.message
        : Array.isArray(error?.message)
          ? error.message.join(" ")
          : typeof error?.error === "string"
            ? error.error
            : "The upload service is unavailable. Please try again.",
    );
  }
  return response;
}

export async function uploadDataset(
  file: File,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: UploadProgress) => void;
  } = {},
): Promise<string> {
  const { signal, onProgress } = options;
  const validationError = await validateDatasetFile(file);
  if (validationError) throw new Error(validationError);
  signal?.throwIfAborted();
  let datasetId: string | undefined;
  let completed = false;
  const progress = (stage: UploadProgress["stage"], uploadedBytes: number) =>
    onProgress?.({ stage, uploadedBytes, totalBytes: file.size });

  try {
    progress("preparing", 0);
    // Let initiation finish even if the user cancels: its ID is needed to abort.
    const response = await post(
      "presigned-urls",
      {
        fileName: file.name,
        fileSize: file.size,
        fileMimeType: getDatasetFormat(file.name)!.mime,
      },
      AbortSignal.timeout(60000),
    );
    const session = await response.json();
    if (typeof session?.datasetId === "string" && session.datasetId)
      datasetId = session.datasetId;
    const urls: unknown = session?.presignedUrls;
    if (
      !datasetId ||
      !Array.isArray(urls) ||
      urls.length !== Math.ceil(file.size / DATASET_PART_SIZE) ||
      !urls.every((url) => {
        if (typeof url !== "string") return false;
        try {
          return ["https:", "http:"].includes(new URL(url).protocol);
        } catch {
          return false;
        }
      })
    )
      throw new Error(
        "The server returned an invalid multipart upload session.",
      );

    signal?.throwIfAborted();
    const parts: { partNumber: number; etag: string }[] = [];
    for (let index = 0; index < urls.length; index++) {
      signal?.throwIfAborted();
      const start = index * DATASET_PART_SIZE;
      const end = Math.min(start + DATASET_PART_SIZE, file.size);
      progress("uploading", start);
      const part = await fetch(urls[index], {
        method: "PUT",
        body: file.slice(start, end),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(120000)])
          : AbortSignal.timeout(120000),
      });
      if (!part.ok)
        throw new Error(`Couldn’t upload part ${index + 1}. Please try again.`);
      const etag = part.headers.get("ETag");
      if (!etag?.trim())
        throw new Error(
          "Storage didn’t return a readable ETag. Please ask your administrator to check the storage CORS settings.",
        );
      parts.push({ partNumber: index + 1, etag });
      progress("uploading", end);
    }
    signal?.throwIfAborted();
    progress("completing", file.size);
    // Completion is a commit: wait for confirmation rather than interrupting it.
    await post("complete", { datasetId, parts }, AbortSignal.timeout(60000));
    completed = true;
    return datasetId;
  } catch (cause) {
    let cleanupFailed = false;
    if (datasetId && !completed) {
      try {
        await post("abort", { datasetId });
      } catch {
        cleanupFailed = true;
      }
    }
    const message = signal?.aborted
      ? "Upload canceled."
      : cause instanceof Error
        ? cause.message
        : "Upload failed. Please try again.";
    throw new Error(
      message +
        (cleanupFailed
          ? " Server cleanup could not be confirmed. Please contact your administrator before retrying."
          : ""),
    );
  }
}
