export async function DELETE(
  _request: Request,
  context: { params: Promise<{ datasetId: string }> },
) {
  const { datasetId } = await context.params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      datasetId,
    )
  )
    return Response.json({ error: "Invalid dataset ID." }, { status: 400 });
  const base = process.env.DATASET_API_URL;
  if (!base)
    return Response.json(
      {
        error:
          "Dataset deletion isn’t connected yet. Please contact your administrator.",
      },
      { status: 503 },
    );
  try {
    const endpoint = new URL(
      `datasets/${encodeURIComponent(datasetId)}`,
      base.endsWith("/") ? base : `${base}/`,
    );
    const response = await fetch(endpoint, {
      method: "DELETE",
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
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
              : "The server couldn’t delete the dataset. Please try again.",
        },
        { status: response.status },
      );
    }
    return new Response(null, { status: 204 });
  } catch {
    return Response.json(
      { error: "The dataset server is unavailable. Please try again." },
      { status: 502 },
    );
  }
}
