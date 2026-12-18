import { datasetUrl } from "./dataset-url";

export type ServerDataset = {
  id: string;
  fileName: string;
  fileSize: number;
  createdAt: string;
  type: string;
  src?: string | null;
};

export type DatasetMeta = {
  total: number;
  lastPage: number;
  currentPage: number;
  perPage: number;
  prev: number | null;
  next: number | null;
};

export type DatasetList = { data: ServerDataset[]; meta: DatasetMeta };
export type DatasetQuery = { page: number; take: number; search: string };
export const DEFAULT_DATASET_QUERY: DatasetQuery = {
  page: 1,
  take: 10,
  search: "",
};

export function parseDatasetList(value: unknown): DatasetList {
  if (
    !value ||
    typeof value !== "object" ||
    !("data" in value) ||
    !("meta" in value)
  )
    throw new Error("The server returned an invalid dataset list.");
  const { data, meta } = value as DatasetList;
  const integer = (n: unknown, min: number) =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= min;
  const pageLink = (n: unknown) => n === null || integer(n, 1);
  if (
    !meta ||
    !integer(meta.total, 0) ||
    !integer(meta.lastPage, 0) ||
    !integer(meta.currentPage, 1) ||
    !integer(meta.perPage, 1) ||
    !pageLink(meta.prev) ||
    !pageLink(meta.next) ||
    !Array.isArray(data) ||
    !data.every((item) => {
      if (
        !item ||
        typeof item.id !== "string" ||
        !item.id ||
        typeof item.fileName !== "string" ||
        !integer(item.fileSize, 0) ||
        typeof item.createdAt !== "string" ||
        !Number.isFinite(Date.parse(item.createdAt)) ||
        typeof item.type !== "string"
      )
        return false;
      if (item.src == null) return true;
      if (typeof item.src !== "string") return false;
      try {
        return ["http:", "https:"].includes(new URL(item.src).protocol);
      } catch {
        return false;
      }
    }) ||
    new Set(data.map((item) => item.id)).size !== data.length
  )
    throw new Error("The server returned an invalid dataset list.");
  return { data, meta };
}

export async function fetchDatasetList(
  query: DatasetQuery,
  signal?: AbortSignal,
): Promise<DatasetList> {
  const params = new URLSearchParams({
    page: String(query.page),
    take: String(query.take),
  });
  if (query.search.trim()) params.set("search", query.search.trim());
  const response = await fetch(datasetUrl(`?${params}`), {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(30000)])
      : AbortSignal.timeout(30000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      typeof result?.message === "string"
        ? result.message
        : Array.isArray(result?.message)
          ? result.message.join(" ")
          : typeof result?.error === "string"
            ? result.error
            : "Couldn’t load your files. Please try again.",
    );
  return parseDatasetList(result);
}
