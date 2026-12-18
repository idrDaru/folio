"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getDatasetFormat } from "@/lib/dataset-files";
import { deleteDataset } from "@/lib/dataset-delete";
import { uploadDataset, type UploadProgress } from "@/lib/multipart-upload";
import {
  DEFAULT_DATASET_QUERY,
  fetchDatasetList,
  type DatasetList,
  type DatasetMeta,
  type DatasetQuery,
} from "@/lib/dataset-list";

export type Dataset = {
  id: string;
  name: string;
  size: number;
  uploadedAt: number;
  fingerprint?: string;
  blob?: Blob;
  serverId?: string;
  src?: string | null;
  type?: string;
};
type Workspace = {
  datasets: Dataset[];
  loading: boolean;
  storageError: string;
  listError: string;
  datasetTotal: number;
  datasetMeta: DatasetMeta | null;
  datasetQuery: DatasetQuery;
  cachedBytes: number;
  refreshDatasets: () => void;
  setDatasetSearch: (search: string) => void;
  setDatasetPage: (page: number) => void;
  uploadProgress:
    | (UploadProgress & {
        fileName: string;
        fileIndex: number;
        fileCount: number;
      })
    | null;
  cancelUpload: () => void;
  addDatasets: (files: File[]) => Promise<{ added: number; errors: string[] }>;
  isDeleting: boolean;
  deleteDatasets: (
    ids: string[],
  ) => Promise<{ deleted: string[]; errors: string[] }>;
};
const Context = createContext<Workspace | null>(null);

async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("folio-workspace", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("datasets", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        new Error(
          "Browser storage is unavailable. Check your browser’s storage settings and try again.",
        ),
      );
  });
}

async function storeChanges(items: Dataset[], removed: string[] = []) {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("datasets", "readwrite");
      const store = transaction.objectStore("datasets");
      items.forEach((item) => store.put(item));
      removed.forEach((id) => store.delete(id));
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () =>
        reject(
          new Error(
            "Couldn’t save your changes. Your browser’s storage may be full.",
          ),
        );
    });
  } finally {
    db.close();
  }
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [cachedDatasets, setCachedDatasets] = useState<Dataset[]>([]);
  const [serverList, setServerList] = useState<DatasetList | null>(null);
  const [datasetQuery, setDatasetQuery] = useState(DEFAULT_DATASET_QUERY);
  const [datasetTotal, setDatasetTotal] = useState(0);
  const [listError, setListError] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState("");
  const [uploadProgress, setUploadProgress] =
    useState<Workspace["uploadProgress"]>(null);
  const uploadController = useRef<AbortController | null>(null);
  const deletionInProgress = useRef(false);
  const [isDeleting, setIsDeleting] = useState(false);
  useEffect(() => () => uploadController.current?.abort(), []);
  const refreshDatasets = useCallback(
    () => setRevision((value) => value + 1),
    [],
  );
  const setDatasetSearch = useCallback((search: string) => {
    setDatasetQuery((current) =>
      current.search === search ? current : { ...current, search, page: 1 },
    );
  }, []);
  const setDatasetPage = useCallback((page: number) => {
    setDatasetQuery((current) =>
      current.page === page ? current : { ...current, page },
    );
  }, []);
  const datasets = useMemo<Dataset[]>(
    () =>
      (serverList?.data ?? []).map((item) => {
        const cached = cachedDatasets.find(
          (entry) => entry.serverId === item.id || entry.id === item.id,
        );
        return {
          id: item.id,
          serverId: item.id,
          name: item.fileName,
          uploadedAt: Date.parse(item.createdAt),
          type: item.type,
          src: item.src,
          blob: cached?.blob,
          size: item.fileSize,
          fingerprint: cached?.fingerprint,
        };
      }),
    [serverList, cachedDatasets],
  );
  const cachedBytes = cachedDatasets.reduce(
    (total, item) => total + (item.blob?.size ?? 0),
    0,
  );
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setListError("");
      setServerList(null);
      try {
        const result = await fetchDatasetList(datasetQuery, controller.signal);
        if (controller.signal.aborted) return;
        if (datasetQuery.page > Math.max(1, result.meta.lastPage)) {
          setDatasetPage(Math.max(1, result.meta.lastPage));
          return;
        }
        setServerList(result);
        if (!datasetQuery.search) setDatasetTotal(result.meta.total);
      } catch (error) {
        if (!controller.signal.aborted)
          setListError(
            error instanceof Error
              ? error.message
              : "Couldn’t load your files. Please try again.",
          );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [datasetQuery, revision, setDatasetPage]);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const db = await database();
        try {
          const items = await new Promise<Dataset[]>((resolve, reject) => {
            const request = db
              .transaction("datasets")
              .objectStore("datasets")
              .getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () =>
              reject(
                new Error(
                  "Couldn’t load your documents. Please reload the page.",
                ),
              );
          });
          if (active) setCachedDatasets(items);
        } finally {
          db.close();
        }
      } catch (error) {
        if (active)
          setStorageError(
            error instanceof Error
              ? error.message
              : "Couldn’t access browser storage.",
          );
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function addDatasets(files: File[]) {
    if (deletionInProgress.current)
      throw new Error("Please wait for dataset deletion to finish.");
    if (uploadController.current)
      throw new Error("An upload is already in progress.");
    if (!files.length) return { added: 0, errors: [] };
    const controller = new AbortController();
    uploadController.current = controller;
    const known = [...cachedDatasets];
    const errors: string[] = [];
    let added = 0;
    try {
      for (const [index, file] of files.entries()) {
        if (controller.signal.aborted) break;
        setUploadProgress({
          fileName: file.name,
          fileIndex: index + 1,
          fileCount: files.length,
          stage: "preparing",
          uploadedBytes: 0,
          totalBytes: file.size,
        });
        const fingerprint = `${file.name}:${file.size}:${file.lastModified}`;
        const existing = known.find((item) => item.fingerprint === fingerprint);
        if (existing?.serverId) {
          errors.push(`${file.name}: already uploaded.`);
          continue;
        }
        try {
          const serverId = await uploadDataset(file, {
            signal: controller.signal,
            onProgress: (progress) =>
              setUploadProgress({
                ...progress,
                fileName: file.name,
                fileIndex: index + 1,
                fileCount: files.length,
              }),
          });
          const item: Dataset = {
            id: serverId,
            serverId,
            name: file.name,
            size: file.size,
            uploadedAt: Date.now(),
            fingerprint,
            blob: file.slice(0, file.size, getDatasetFormat(file.name)!.mime),
          };
          added++;
          if (existing) known.splice(known.indexOf(existing), 1);
          known.push(item);
          setCachedDatasets((current) => [
            ...current.filter((entry) => entry.id !== existing?.id),
            item,
          ]);
          try {
            await storeChanges([item], existing ? [existing.id] : []);
          } catch {
            errors.push(
              `${file.name}: uploaded to the server, but this browser couldn’t save its local preview. Keep this page open to access it.`,
            );
          }
        } catch (cause) {
          errors.push(
            `${file.name}: ${cause instanceof Error ? cause.message : "Upload failed. Please try again."}`,
          );
          if (controller.signal.aborted) break;
        }
      }
      return { added, errors };
    } finally {
      uploadController.current = null;
      setUploadProgress(null);
      if (added) {
        setDatasetTotal((current) => current + added);
        setDatasetPage(1);
        refreshDatasets();
      }
    }
  }

  async function deleteDatasets(ids: string[]) {
    if (deletionInProgress.current || uploadController.current)
      throw new Error("Another dataset operation is in progress.");
    deletionInProgress.current = true;
    setIsDeleting(true);
    const uniqueIds = [...new Set(ids)];
    const deleted: string[] = [];
    const errors: string[] = [];
    try {
      const results = await Promise.allSettled(uniqueIds.map(deleteDataset));
      results.forEach((result, index) => {
        const id = uniqueIds[index];
        if (result.status === "fulfilled") deleted.push(id);
        else
          errors.push(
            `${datasets.find((item) => item.id === id)?.name ?? "Dataset"}: ${result.reason instanceof Error ? result.reason.message : "Deletion failed. Please try again."}`,
          );
      });
      if (deleted.length) {
        setCachedDatasets((current) =>
          current.filter(
            (item) =>
              !deleted.includes(item.id) &&
              !deleted.includes(item.serverId ?? ""),
          ),
        );
        setServerList((current) =>
          current
            ? {
                ...current,
                data: current.data.filter((item) => !deleted.includes(item.id)),
              }
            : null,
        );
        setDatasetTotal((current) => Math.max(0, current - deleted.length));
        const cachedIds = cachedDatasets
          .filter(
            (item) =>
              deleted.includes(item.id) ||
              deleted.includes(item.serverId ?? ""),
          )
          .map((item) => item.id);
        try {
          if (cachedIds.length) await storeChanges([], cachedIds);
        } catch {
          errors.push(
            "The datasets were deleted from the server, but local preview cleanup failed. Clear this browser’s data to free the remaining space.",
          );
        }
        refreshDatasets();
      }
      return { deleted, errors };
    } finally {
      deletionInProgress.current = false;
      setIsDeleting(false);
    }
  }
  return (
    <Context.Provider
      value={{
        datasets,
        loading,
        storageError,
        listError,
        datasetTotal,
        datasetMeta: serverList?.meta ?? null,
        datasetQuery,
        cachedBytes,
        refreshDatasets,
        setDatasetSearch,
        setDatasetPage,
        addDatasets,
        deleteDatasets,
        isDeleting,
        uploadProgress,
        cancelUpload: () => uploadController.current?.abort(),
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useWorkspace() {
  const workspace = useContext(Context);
  if (!workspace) throw new Error("WorkspaceProvider is required.");
  return workspace;
}
export function formatSize(bytes: number) {
  if (bytes === 0) return "0 KB";
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
