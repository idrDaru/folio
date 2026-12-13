"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./icon";
import { formatSize, useWorkspace } from "./workspace";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isDatasets = pathname === "/datasets";
  const { datasets } = useWorkspace();
  const [mobileOpen, setMobileOpen] = useState(false);
  const helpDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [mobileOpen]);

  return (
    <div className="app-shell">
      {mobileOpen && (
        <button
          className="mobile-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={`sidebar ${mobileOpen ? "is-open" : ""}`}
        aria-label="Main navigation"
      >
        <Link
          href="/"
          className="brand"
          onClick={() => setMobileOpen(false)}
          aria-label="Folio home"
        >
          <span className="brand-mark">
            <i />
            <i />
            <i />
            <i />
          </span>
          folio<span className="brand-period">.</span>
        </Link>
        <div className="workspace-switch">
          <span className="workspace-monogram">W</span>
          <div>
            <strong>My workspace</strong>
            <span>Personal workspace</span>
          </div>
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav>
          <Link
            className={`nav-item ${!isDatasets ? "active" : ""}`}
            href="/"
            aria-current={!isDatasets ? "page" : undefined}
            onClick={() => setMobileOpen(false)}
          >
            <Icon name="chat" />
            Chatbot{!isDatasets && <span className="nav-active-dot" />}
          </Link>
          <Link
            className={`nav-item ${isDatasets ? "active" : ""}`}
            href="/datasets"
            aria-current={isDatasets ? "page" : undefined}
            onClick={() => setMobileOpen(false)}
          >
            <Icon name="database" />
            Datasets<span className="nav-count">{datasets.length}</span>
          </Link>
        </nav>
        <div className="sidebar-note">
          <span className="small-line" />
          <p>
            A little space for
            <br />
            everything you know.
          </p>
        </div>
        <div className="sidebar-bottom">
          <div className="library-card">
            <div className="library-card-heading">
              <Icon name="drive" size={16} />
              <span>Your library</span>
              <span className="local-tag">LOCAL</span>
            </div>
            <strong>
              {datasets.length}{" "}
              <span>file{datasets.length === 1 ? "" : "s"}</span>
            </strong>
            <div className="library-card-footer">
              <span>
                {formatSize(
                  datasets.reduce((total, item) => total + item.size, 0),
                )}{" "}
                stored on this device
              </span>
              <Link href="/datasets" aria-label="Manage your library">
                <Icon name="arrow-up-right" size={15} />
              </Link>
            </div>
          </div>
          <button
            className="help-link"
            onClick={() => helpDialog.current?.showModal()}
          >
            <Icon name="book" size={17} />A quick guide
            <Icon name="arrow-up-right" size={14} />
          </button>
          <div className="profile">
            <span className="profile-avatar">Y</span>
            <div>
              <strong>Your workspace</strong>
              <span>Make room for ideas.</span>
            </div>
            <span className="profile-status" aria-label="Local workspace" />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              <Icon name="menu" />
            </button>
            <span>Workspace</span>
            <Icon name="chevron-right" size={12} />
            <strong>{isDatasets ? "Datasets" : "Chatbot"}</strong>
          </div>
          <div className="topbar-right">
            <span className="workspace-status">
              <span />
              Personal workspace
            </span>
            <span className="topbar-divider" />
            <span className="topbar-avatar">Y</span>
          </div>
        </header>
        <main id="main-content">{children}</main>
        <footer className="app-footer">
          <span>A little knowledge goes a long way.</span>
          <span>
            MADE FOR YOUR NEXT BIG IDEA <Icon name="sparkles" size={12} />
          </span>
        </footer>
      </div>
      <dialog ref={helpDialog} className="modal help-modal">
        <div className="modal-heading">
          <span className="eyebrow">MEET YOUR WORKSPACE</span>
          <button
            className="icon-button"
            aria-label="Close guide"
            onClick={() => helpDialog.current?.close()}
          >
            <Icon name="close" />
          </button>
        </div>
        <h2>A little guide to Folio.</h2>
        <p>
          Add your PDFs and videos in <strong>Datasets</strong>. You can upload,
          search, preview, download, and delete files. Supported formats are
          PDF, MP4, WebM, and MOV, up to 20 MB per file. Video playback depends
          on your browser’s codec support.
        </p>
        <p>
          Files are saved in this browser on this device. Clearing browser data
          removes your library.
        </p>
        <p>
          Use <strong>Chatbot</strong> to ask questions once your administrator
          connects the assistant. Local documents are not automatically sent to
          an AI service.
        </p>
        <button
          className="button primary"
          onClick={() => helpDialog.current?.close()}
        >
          Got it
          <Icon name="check" size={16} />
        </button>
      </dialog>
    </div>
  );
}
