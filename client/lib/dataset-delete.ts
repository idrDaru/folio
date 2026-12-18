import { datasetUrl } from "./dataset-url";

export async function deleteDataset(datasetId: string): Promise<void> {
  const response = await fetch(
    datasetUrl(`/${encodeURIComponent(datasetId)}`),
    {
      method: "DELETE",
      signal: AbortSignal.timeout(30000),
    },
  );
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(
      typeof error?.message === "string"
        ? error.message
        : Array.isArray(error?.message)
          ? error.message.join(" ")
          : typeof error?.error === "string"
            ? error.error
            : "Couldn’t delete the dataset. Please try again.",
    );
  }
}
