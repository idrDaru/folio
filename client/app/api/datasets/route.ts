import { parseDatasetList } from "@/lib/dataset-list";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const page = params.get("page") ?? "1";
  const take = params.get("take") ?? "10";
  if (
    !/^[1-9]\d*$/.test(page) ||
    !Number.isSafeInteger(Number(page)) ||
    !/^[1-9]\d*$/.test(take) ||
    Number(take) > 100
  )
    return Response.json(
      { error: "Invalid dataset pagination." },
      { status: 400 },
    );
  const base = process.env.DATASET_API_URL;
  if (!base)
    return Response.json(
      {
        error:
          "The dataset library isn’t connected yet. Please contact your administrator.",
      },
      { status: 503 },
    );
  try {
    const endpoint = new URL(
      "datasets",
      base.endsWith("/") ? base : `${base}/`,
    );
    endpoint.searchParams.set("page", page);
    endpoint.searchParams.set("take", take);
    const search = params.get("search")?.trim();
    if (search) endpoint.searchParams.set("search", search);
    const response = await fetch(endpoint, {
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(30000)]),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      const message = Array.isArray(result?.message)
        ? result.message.join(" ")
        : result?.message;
      return Response.json(
        {
          error:
            typeof message === "string"
              ? message
              : "The server couldn’t load your files. Please try again.",
        },
        { status: response.status },
      );
    }
    return Response.json(parseDatasetList(await response.json()), {
      headers: { "Cache-Control": "no-store", Vary: "Accept" },
    });
  } catch {
    return Response.json(
      {
        error:
          "The dataset library is unavailable. Please try again in a moment.",
      },
      { status: 502 },
    );
  }
}
