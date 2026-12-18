"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { type Dataset, formatSize, useWorkspace } from "@/components/workspace";
import { DATASET_ACCEPT, getDatasetFormat } from "@/lib/dataset-files";

export default function DatasetsPage() {
  const {
    datasets,
    loading,
    storageError,
    addDatasets,
    deleteDatasets,
    isDeleting,
    uploadProgress,
    cancelUpload,
    listError,
    datasetTotal,
    datasetMeta,
    datasetQuery,
    cachedBytes,
    refreshDatasets,
    setDatasetSearch,
    setDatasetPage,
  } = useWorkspace();
  const [search, setSearch] = useState(datasetQuery.search);
  useEffect(() => {
    const timer = setTimeout(() => setDatasetSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search, setDatasetSearch]);
  const [selected, setSelected] = useState<string[]>([]);
  const [working, setBusy] = useState(false);
  const busy = working || !!uploadProgress || isDeleting;
  const busyRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(
    null,
  );
  const [pendingDelete, setPendingDelete] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const filesHeading = useRef<HTMLHeadingElement>(null);
  const [preview, setPreview] = useState<{
    name: string;
    url: string;
    isVideo: boolean;
    isObjectUrl: boolean;
  } | null>(null);
  const [previewError, setPreviewError] = useState(false);
  useEffect(
    () => () => {
      if (preview?.isObjectUrl) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  const visible = loading ? [] : datasets;
  const selectable = visible;
  const selectedOnPage = selected.filter((id) =>
    selectable.some((item) => item.id === id),
  );
  const allSelected =
    selectable.length > 0 &&
    selectable.every((item) => selectedOnPage.includes(item.id));
  const displayNotice =
    notice ??
    (storageError
      ? {
          text: `${storageError} Server uploads are still available, but local previews may not persist.`,
          error: true,
        }
      : null);

  async function upload(files: File[]) {
    if (busyRef.current || busy || loading || !files.length) return;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await addDatasets(files);
      const success = result.added
        ? `${result.added} file${result.added === 1 ? "" : "s"} uploaded to the server.`
        : "";
      setNotice({
        text: [success, ...result.errors].filter(Boolean).join(" "),
        error: result.errors.length > 0,
      });
    } catch (error) {
      setNotice({
        text:
          error instanceof Error
            ? error.message
            : "Upload failed. Please try again.",
        error: true,
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function confirmDelete(ids: string[]) {
    setPendingDelete(ids);
    deleteDialog.current?.showModal();
  }
  async function remove() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await deleteDatasets(pendingDelete);
      setSelected((current) =>
        current.filter((id) => !result.deleted.includes(id)),
      );
      setNotice({
        text: [
          result.deleted.length
            ? `${result.deleted.length} dataset${result.deleted.length === 1 ? "" : "s"} deleted.`
            : "",
          ...result.errors,
        ]
          .filter(Boolean)
          .join(" "),
        error: result.errors.length > 0,
      });
      deleteDialog.current?.close();
      filesHeading.current?.focus({ preventScroll: true });
      setPendingDelete([]);
    } catch (error) {
      deleteDialog.current?.close();
      setNotice({
        text:
          error instanceof Error
            ? error.message
            : "Couldn’t delete the dataset. Please try again.",
        error: true,
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  function openPreview(item: Dataset) {
    if (!item.blob && !item.src) return;
    setPreviewError(false);
    setPreview({
      name: item.name,
      url: item.blob ? URL.createObjectURL(item.blob) : item.src!,
      isObjectUrl: !!item.blob,
      isVideo:
        item.type === "VIDEO" || getDatasetFormat(item.name)?.kind === "video",
    });
    previewDialog.current?.showModal();
  }

  return (
    <div className="datasets-page">
      <div className="page-heading">
        <div>
          <div className="heading-eyebrow">
            <span />
            YOUR KNOWLEDGE BASE
          </div>
          <h1>
            Good answers start here<span className="green-text">.</span>
          </h1>
          <p>Give your ideas a home. Upload and manage your PDFs and videos.</p>
        </div>
        <button
          className="button primary"
          onClick={() => fileInput.current?.click()}
          disabled={busy || loading}
        >
          <Icon name="plus" size={17} />
          Upload files
        </button>
      </div>
      <div className="dataset-stats">
        <div>
          <span className="stat-icon">
            <Icon name="file" size={19} />
          </span>
          <div>
            <span>Total files</span>
            <strong>
              {loading || listError ? "—" : datasetTotal}
              <small>PDFs & videos</small>
            </strong>
          </div>
        </div>
        <div>
          <span className="stat-icon">
            <Icon name="drive" size={19} />
          </span>
          <div>
            <span>Local previews</span>
            <strong>
              {formatSize(cachedBytes)}
              <small>on this device</small>
            </strong>
          </div>
        </div>
        <div>
          <span className="stat-icon">
            <Icon name="shield" size={19} />
          </span>
          <div>
            <span>Upload destination</span>
            <strong className="stat-note">
              Server storage<small>With local previews</small>
            </strong>
          </div>
        </div>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept={DATASET_ACCEPT}
        multiple
        className="sr-only"
        aria-label="Upload PDFs and videos"
        tabIndex={-1}
        onChange={(event) => void upload(Array.from(event.target.files || []))}
      />
      <button
        className={`upload-zone ${dragging ? "dragging" : ""} ${busy ? "upload-busy" : ""}`}
        disabled={busy || loading}
        onClick={() => fileInput.current?.click()}
        onDragEnter={(event) => {
          event.preventDefault();
          dragDepth.current++;
          setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          dragDepth.current--;
          if (dragDepth.current <= 0) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          void upload(Array.from(event.dataTransfer.files));
        }}
      >
        <span className="upload-icon">
          <Icon name="upload" size={25} />
        </span>
        <strong>
          {busy
            ? "Working on your files…"
            : dragging
              ? "Drop your PDFs and videos here"
              : "A little knowledge goes a long way."}
        </strong>
        <span className="upload-description">
          Drag and drop your PDFs and videos here, or <span>browse files</span>
        </span>
        <span className="upload-format">
          <Icon name="file" size={12} />
          PDF, MP4, WebM, MOV<span>·</span>Up to 20 MB per file
        </span>
      </button>
      {uploadProgress && (
        <div className="upload-progress" role="status" aria-live="polite">
          <div className="upload-progress-heading">
            <span>
              <strong>
                {uploadProgress.stage === "preparing"
                  ? "Preparing"
                  : uploadProgress.stage === "completing"
                    ? "Finalizing"
                    : "Uploading"}{" "}
                {uploadProgress.fileName}
              </strong>
              <small>
                File {uploadProgress.fileIndex} of {uploadProgress.fileCount} ·{" "}
                {formatSize(uploadProgress.uploadedBytes)} of{" "}
                {formatSize(uploadProgress.totalBytes)}
              </small>
            </span>
            <button
              className="button secondary"
              onClick={cancelUpload}
              disabled={uploadProgress.stage === "completing"}
            >
              Cancel upload
            </button>
          </div>
          <progress
            aria-label={`Upload progress for ${uploadProgress.fileName}`}
            max={uploadProgress.totalBytes || 1}
            value={uploadProgress.uploadedBytes}
          />
        </div>
      )}
      {displayNotice && (
        <div
          className={`notice ${displayNotice.error ? "error" : "success"}`}
          role={displayNotice.error ? "alert" : "status"}
        >
          <Icon name={displayNotice.error ? "info" : "check"} size={17} />
          <span>{displayNotice.text}</span>
          {notice && (
            <button
              className="icon-button"
              aria-label="Dismiss notification"
              onClick={() => setNotice(null)}
            >
              <Icon name="close" size={15} />
            </button>
          )}
        </div>
      )}
      {listError && (
        <div className="notice error" role="alert">
          <Icon name="info" size={17} />
          <span>{listError}</span>
          <button
            className="button secondary"
            onClick={refreshDatasets}
            disabled={loading}
          >
            Retry
          </button>
        </div>
      )}
      <section className="documents-section" aria-label="Your files">
        <div className="documents-toolbar">
          <div className="documents-title">
            <h2 ref={filesHeading} tabIndex={-1}>
              Your files
            </h2>
            <span className="count-badge">{datasetMeta?.total ?? "—"}</span>
          </div>
          <div className="documents-controls">
            {selectedOnPage.length > 0 && (
              <button
                className="button danger-subtle"
                onClick={() => confirmDelete(selectedOnPage)}
                disabled={busy}
              >
                <Icon name="trash" size={14} />
                Delete ({selectedOnPage.length})
              </button>
            )}
            <label className="search-field">
              <Icon name="search" size={16} />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setSelected([]);
                }}
                placeholder="Search files…"
                aria-label="Search files"
              />
              {search && (
                <button
                  className="icon-button"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                >
                  <Icon name="close" size={13} />
                </button>
              )}
            </label>
            <button
              className="button secondary"
              disabled={loading || busy}
              onClick={() => {
                setDatasetSearch(search.trim());
                refreshDatasets();
              }}
            >
              <Icon name="refresh" size={14} />
              Refresh
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="checkbox-cell">
                  <input
                    type="checkbox"
                    aria-label="Select all datasets on this page"
                    checked={allSelected}
                    disabled={!selectable.length || busy}
                    onChange={() =>
                      setSelected(
                        allSelected ? [] : selectable.map((item) => item.id),
                      )
                    }
                  />
                </th>
                <th>File name</th>
                <th>File size</th>
                <th>Date added</th>
                <th>Status</th>
                <th className="actions-cell">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr
                  key={item.id}
                  className={
                    selectedOnPage.includes(item.id) ? "selected-row" : ""
                  }
                >
                  <td className="checkbox-cell">
                    <input
                      type="checkbox"
                      aria-label={`Select ${item.name}`}
                      checked={selectedOnPage.includes(item.id)}
                      disabled={busy}
                      onChange={() =>
                        setSelected((current) =>
                          current.includes(item.id)
                            ? current.filter((id) => id !== item.id)
                            : [...current, item.id],
                        )
                      }
                    />
                  </td>
                  <td>
                    <button
                      className="document-name"
                      onClick={() => openPreview(item)}
                      disabled={!item.blob && !item.src}
                      title={
                        !item.blob && !item.src
                          ? "A preview isn’t available yet. Refresh to try again."
                          : `Preview ${item.name}`
                      }
                    >
                      <span
                        className={`pdf-icon ${getDatasetFormat(item.name)?.kind === "video" ? "video-icon" : ""}`}
                      >
                        <Icon
                          name={
                            getDatasetFormat(item.name)?.kind === "video"
                              ? "video"
                              : "file"
                          }
                          size={19}
                        />
                        <span>
                          {getDatasetFormat(item.name)?.label || "FILE"}
                        </span>
                      </span>
                      <span>
                        <strong>{item.name}</strong>
                        <small>
                          {getDatasetFormat(item.name)?.kind === "video"
                            ? "Video"
                            : "PDF document"}
                        </small>
                      </span>
                    </button>
                  </td>
                  <td className="muted">{formatSize(item.size)}</td>
                  <td className="muted">
                    {new Date(item.uploadedAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </td>
                  <td>
                    <span className="status-badge">
                      <span />
                      {item.src || item.blob
                        ? "Available"
                        : "Preview unavailable"}
                    </span>
                  </td>
                  <td className="actions-cell">
                    <button
                      className="icon-button delete-button"
                      aria-label={`Delete ${item.name}`}
                      onClick={() => confirmDelete([item.id])}
                      disabled={busy}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && (
            <div className="empty-documents">
              <div className="empty-folder">
                <Icon name={search ? "search" : "folder"} size={29} />
              </div>
              <h3>
                {loading
                  ? "Opening your library…"
                  : listError
                    ? "Couldn’t load your files"
                    : search
                      ? "No matching files"
                      : "Room for your next big idea"}
              </h3>
              <p>
                {listError
                  ? "Try refreshing the library to load your server files."
                  : search
                    ? "Try a different name or clear your search."
                    : "Your files will appear here. Start by adding a PDF or video."}
              </p>
              {!loading &&
                !listError &&
                (search ? (
                  <button className="text-button" onClick={() => setSearch("")}>
                    Clear search
                    <Icon name="arrow-up-right" size={14} />
                  </button>
                ) : (
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => fileInput.current?.click()}
                  >
                    <Icon name="plus" size={14} />
                    Add your first file
                  </button>
                ))}
            </div>
          )}
        </div>
        <div className="table-footer">
          <span>
            {loading
              ? "Loading files…"
              : datasetMeta
                ? `Showing ${visible.length ? `${(datasetMeta.currentPage - 1) * datasetMeta.perPage + 1}–${(datasetMeta.currentPage - 1) * datasetMeta.perPage + visible.length}` : "0"} of ${datasetMeta.total} files`
                : "Files unavailable"}
          </span>
          <span>
            <Icon name="shield" size={13} />
            Server library · Newest first
          </span>
        </div>
        {datasetMeta && (
          <div className="dataset-pagination" aria-label="File pagination">
            <span>
              Page {datasetMeta.currentPage} of{" "}
              {Math.max(1, datasetMeta.lastPage)}
            </span>
            <div>
              <button
                className="button secondary"
                disabled={loading || busy || datasetMeta.prev === null}
                onClick={() => {
                  setSelected([]);
                  setDatasetPage(datasetMeta.prev!);
                }}
              >
                <Icon
                  name="chevron-right"
                  className="previous-chevron"
                  size={13}
                />
                Previous
              </button>
              <button
                className="button secondary"
                disabled={loading || busy || datasetMeta.next === null}
                onClick={() => {
                  setSelected([]);
                  setDatasetPage(datasetMeta.next!);
                }}
              >
                Next
                <Icon name="chevron-right" size={13} />
              </button>
            </div>
          </div>
        )}
      </section>
      <div className="dataset-tip">
        <span className="tip-icon">
          <Icon name="bulb" size={19} />
        </span>
        <div>
          <strong>A good source makes all the difference.</strong>
          <p>
            Use clear, text-based PDFs and videos with clear audio. Keep your
            library up to date for more useful conversations.
          </p>
        </div>
        <span className="tip-label">A LITTLE TIP</span>
      </div>
      <dialog
        ref={deleteDialog}
        className="modal"
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <div className="delete-modal-icon">
          <Icon name="trash" size={22} />
        </div>
        <h2>
          Delete{" "}
          {pendingDelete.length === 1
            ? "this dataset"
            : `${pendingDelete.length} datasets`}
          ?
        </h2>
        <p>
          {pendingDelete.length === 1
            ? `“${datasets.find((item) => item.id === pendingDelete[0])?.name || "This dataset"}” will be deleted from the server library.`
            : "These datasets will be deleted from the server library."}{" "}
          Their local preview copies will also be removed. This cannot be
          undone.
        </p>
        <div className="modal-actions">
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => deleteDialog.current?.close()}
          >
            Keep {pendingDelete.length === 1 ? "file" : "files"}
          </button>
          <button
            className="button danger"
            disabled={busy}
            onClick={() => void remove()}
          >
            <Icon name="trash" size={15} />
            {busy ? "Deleting…" : "Delete"}
          </button>
        </div>
      </dialog>
      <dialog
        ref={previewDialog}
        className="modal preview-modal"
        onClose={() => setPreview(null)}
      >
        <div className="preview-header">
          <div>
            <Icon name={preview?.isVideo ? "video" : "file"} size={18} />
            <strong>{preview?.name}</strong>
          </div>
          <div>
            {preview && (
              <a
                className="icon-button"
                href={preview.url}
                download={preview.name}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Download file"
              >
                <Icon name="download" size={18} />
              </a>
            )}
            <button
              className="icon-button"
              aria-label="Close file preview"
              onClick={() => previewDialog.current?.close()}
            >
              <Icon name="close" size={19} />
            </button>
          </div>
        </div>
        {preview?.isVideo ? (
          <div className="video-preview">
            <video
              key={preview.url}
              src={preview.url}
              controls
              playsInline
              preload="metadata"
              aria-label={`Preview of ${preview.name}`}
              onError={() => setPreviewError(true)}
            />
            {previewError && (
              <p role="status">
                This browser can’t play this video.{" "}
                <a
                  href={preview.url}
                  download={preview.name}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Download the video
                </a>{" "}
                to watch it.
              </p>
            )}
          </div>
        ) : (
          preview && (
            <object
              data={preview.url}
              type="application/pdf"
              aria-label={`Preview of ${preview.name}`}
            >
              <p>
                This browser can’t display PDFs.{" "}
                <a
                  href={preview.url}
                  download={preview.name}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Download the PDF
                </a>{" "}
                to read it.
              </p>
            </object>
          )
        )}
      </dialog>
    </div>
  );
}
