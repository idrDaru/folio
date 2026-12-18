import { getDatasetFormat, MAX_FILE_SIZE } from "@/lib/dataset-files";

const actions = ["presigned-urls", "complete", "abort"];
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validBody(action: string, body: Record<string, unknown>) {
  if (action === "presigned-urls") {
    return (
      typeof body.fileName === "string" &&
      !!body.fileName.trim() &&
      typeof body.fileMimeType === "string" &&
      getDatasetFormat(body.fileName)?.mime === body.fileMimeType &&
      typeof body.fileSize === "number" &&
      Number.isSafeInteger(body.fileSize) &&
      body.fileSize > 0 &&
      body.fileSize <= MAX_FILE_SIZE
    );
  }
  if (typeof body.datasetId !== "string" || !uuid.test(body.datasetId))
    return false;
  if (action === "abort") return true;
  return (
    Array.isArray(body.parts) &&
    body.parts.length > 0 &&
    body.parts.length <= 10000 &&
    body.parts.every(
      (part: unknown, index: number) =>
        !!part &&
        typeof part === "object" &&
        "partNumber" in part &&
        part.partNumber === index + 1 &&
        "etag" in part &&
        typeof part.etag === "string" &&
        !!part.etag.trim(),
    )
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ action: string }> },
) {
  const { action } = await context.params;
  if (!actions.includes(action))
    return Response.json(
      { error: "Unknown upload operation." },
      { status: 404 },
    );
  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== "object" || !validBody(action, body))
      throw new Error("Invalid request");
  } catch {
    return Response.json(
      { error: "The upload request is invalid." },
      { status: 400 },
    );
  }

  const base = process.env.DATASET_API_URL;
  if (!base)
    return Response.json(
      {
        error:
          "Dataset uploads aren’t connected yet. Please contact your administrator.",
      },
      { status: 503 },
    );
  try {
    const endpoint = new URL(
      `datasets/multipart/${action}`,
      base.endsWith("/") ? base : `${base}/`,
    );
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      const message = Array.isArray(error?.message)
        ? error.message.join(" ")
        : error?.message;
      return Response.json(
        {
          error:
            typeof message === "string"
              ? message
              : "The server couldn’t process the upload. Please try again.",
        },
        { status: response.status },
      );
    }
    if (action === "presigned-urls")
      return Response.json(await response.json());
    return new Response(null, { status: 204 });
  } catch {
    return Response.json(
      {
        error:
          "The upload server is unavailable. Please try again in a moment.",
      },
      { status: 502 },
    );
  }
}
