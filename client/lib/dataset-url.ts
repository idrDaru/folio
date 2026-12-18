export function datasetUrl(suffix = "") {
  const base = (process.env.NEXT_PUBLIC_DATASET_API_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  return `${base}/datasets${suffix}`;
}
