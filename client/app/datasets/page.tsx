"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { type Dataset, formatSize, useWorkspace } from "@/components/workspace";
import { DATASET_ACCEPT, getDatasetFormat } from "@/lib/dataset-files";

export default function DatasetsPage() {
  const { datasets, loading, storageError, addDatasets, deleteDatasets } =
    useWorkspace();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("newest");
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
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
  const [preview, setPreview] = useState<{
    name: string;
    url: string;
    isVideo: boolean;
  } | null>(null);
  const [previewError, setPreviewError] = useState(false);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  const totalSize = datasets.reduce((total, item) => total + item.size, 0);
  const visible = datasets
    .filter((item) => item.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "size"
          ? b.size - a.size
          : b.uploadedAt - a.uploadedAt,
    );
  const allSelected =
    visible.length > 0 && visible.every((item) => selected.includes(item.id));

  async function upload(files: File[]) {
    if (busyRef.current || loading || !files.length || storageError) return;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await addDatasets(files);
      const success = result.added
        ? `${result.added} file${result.added === 1 ? "" : "s"} added to your library.`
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
      await deleteDatasets(pendingDelete);
      setSelected((current) =>
        current.filter((id) => !pendingDelete.includes(id)),
      );
      setNotice({
        text: `${pendingDelete.length} file${pendingDelete.length === 1 ? "" : "s"} deleted.`,
        error: false,
      });
      deleteDialog.current?.close();
      setPendingDelete([]);
    } catch (error) {
      deleteDialog.current?.close();
      setNotice({
        text:
          error instanceof Error
            ? error.message
            : "Couldn’t delete the file. Please try again.",
        error: true,
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  function openPreview(item: Dataset) {
    setPreviewError(false);
    setPreview({
      name: item.name,
      url: URL.createObjectURL(item.blob),
      isVideo: getDatasetFormat(item.name)?.kind === "video",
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
          disabled={busy || loading || !!storageError}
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
              {loading ? "—" : datasets.length}
              <small>PDFs & videos</small>
            </strong>
          </div>
        </div>
        <div>
          <span className="stat-icon">
            <Icon name="drive" size={19} />
          </span>
          <div>
            <span>Storage used</span>
            <strong>
              {loading ? "—" : formatSize(totalSize)}
              <small>on this device</small>
            </strong>
          </div>
        </div>
        <div>
          <span className="stat-icon">
            <Icon name="shield" size={19} />
          </span>
          <div>
            <span>Your files, your space</span>
            <strong className="stat-note">
              Saved locally<small>Private to this browser</small>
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
        disabled={busy || loading || !!storageError}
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
            ? "Adding your files…"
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
      {(notice || storageError) && (
        <div
          className={`notice ${notice?.error || storageError ? "error" : "success"}`}
          role={notice?.error || storageError ? "alert" : "status"}
        >
          <Icon
            name={notice?.error || storageError ? "info" : "check"}
            size={17}
          />
          <span>{storageError || notice?.text}</span>
          {!storageError && (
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
      <section className="documents-section" aria-label="Your files">
        <div className="documents-toolbar">
          <div className="documents-title">
            <h2>Your files</h2>
            <span className="count-badge">{datasets.length}</span>
          </div>
          <div className="documents-controls">
            {selected.length > 0 && (
              <button
                className="button danger-subtle"
                onClick={() => confirmDelete(selected)}
                disabled={busy}
              >
                <Icon name="trash" size={14} />
                Delete ({selected.length})
              </button>
            )}
            <label className="search-field">
              <Icon name="search" size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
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
            <label className="sort-field">
              <Icon name="clock" size={14} />
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label="Sort files"
              >
                <option value="newest">Newest first</option>
                <option value="name">Name A–Z</option>
                <option value="size">Largest first</option>
              </select>
              <Icon name="chevron-down" size={12} />
            </label>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="checkbox-cell">
                  <input
                    type="checkbox"
                    aria-label="Select all visible files"
                    checked={allSelected}
                    disabled={!visible.length || busy}
                    onChange={() =>
                      setSelected(
                        allSelected
                          ? selected.filter(
                              (id) => !visible.some((item) => item.id === id),
                            )
                          : [
                              ...new Set([
                                ...selected,
                                ...visible.map((item) => item.id),
                              ]),
                            ],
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
                  className={selected.includes(item.id) ? "selected-row" : ""}
                >
                  <td className="checkbox-cell">
                    <input
                      type="checkbox"
                      aria-label={`Select ${item.name}`}
                      checked={selected.includes(item.id)}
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
                      Stored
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
                  : search
                    ? "No matching files"
                    : "Room for your next big idea"}
              </h3>
              <p>
                {search
                  ? "Try a different name or clear your search."
                  : "Your files will appear here. Start by adding a PDF or video."}
              </p>
              {!loading &&
                (search ? (
                  <button className="text-button" onClick={() => setSearch("")}>
                    Clear search
                    <Icon name="arrow-up-right" size={14} />
                  </button>
                ) : (
                  <button
                    className="text-button"
                    disabled={busy || !!storageError}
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
              : `Showing ${visible.length} of ${datasets.length} files`}
          </span>
          <span>
            <Icon name="shield" size={13} />
            Only you can access this local library
          </span>
        </div>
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
            ? "this file"
            : `${pendingDelete.length} files`}
          ?
        </h2>
        <p>
          {pendingDelete.length === 1
            ? `“${datasets.find((item) => item.id === pendingDelete[0])?.name || "This file"}” will be removed from your library.`
            : "These files will be removed from your library."}{" "}
          You can upload them again anytime.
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
                <a href={preview.url} download={preview.name}>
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
                <a href={preview.url} download={preview.name}>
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
