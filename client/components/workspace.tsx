"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { getDatasetFormat, validateDatasetFile } from "@/lib/dataset-files";

export type Dataset = {
  id: string;
  name: string;
  size: number;
  uploadedAt: number;
  fingerprint: string;
  blob: Blob;
};
type Workspace = {
  datasets: Dataset[];
  loading: boolean;
  storageError: string;
  addDatasets: (files: File[]) => Promise<{ added: number; errors: string[] }>;
  deleteDatasets: (ids: string[]) => Promise<void>;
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
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState("");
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
          if (active) setDatasets(items);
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
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function addDatasets(files: File[]) {
    const accepted: Dataset[] = [];
    const errors: string[] = [];
    for (const file of files) {
      const error = await validateDatasetFile(file);
      if (error) {
        errors.push(`${file.name}: ${error}`);
        continue;
      }
      const fingerprint = `${file.name}:${file.size}:${file.lastModified}`;
      if (
        [...datasets, ...accepted].some(
          (item) => item.fingerprint === fingerprint,
        )
      ) {
        errors.push(`${file.name}: already in your library.`);
        continue;
      }
      accepted.push({
        id: crypto.randomUUID(),
        name: file.name,
        size: file.size,
        uploadedAt: Date.now(),
        fingerprint,
        blob: file.slice(0, file.size, getDatasetFormat(file.name)!.mime),
      });
    }
    if (accepted.length) {
      await storeChanges(accepted);
      setDatasets((current) => [...current, ...accepted]);
    }
    return { added: accepted.length, errors };
  }

  async function deleteDatasets(ids: string[]) {
    await storeChanges([], ids);
    setDatasets((current) => current.filter((item) => !ids.includes(item.id)));
  }
  return (
    <Context.Provider
      value={{ datasets, loading, storageError, addDatasets, deleteDatasets }}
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
