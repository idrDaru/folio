# Folio client

A responsive dark workspace with two pages:

- `/` — chatbot with suggested prompts, message history, copy answers, keyboard submission, loading/error states, and new conversations.
- `/datasets` — server-backed PDF and video library with pagination, debounced server search, refresh, multipart uploads, progress/cancellation, previews/downloads, and individual or bulk deletion. Videos use a native player with controls; playback depends on browser codec support, with a download fallback.

Run from `client` with `bun run dev` (or `npm run dev`). Validate with `bun run test`, `bun run lint`, `bunx tsc --noEmit`, and `bun run build`.

## Connect dataset uploads

Copy `.env.example` to `.env.local` and set `DATASET_API_URL` to the Nest server’s base URL, including any global API prefix. For example, use `http://localhost:3001` when starting Nest with `PORT=3001` and running the client on port 3000. Next.js uses this value as `NEXT_PUBLIC_DATASET_API_URL` for browser dataset requests; set `NEXT_PUBLIC_DATASET_API_URL` explicitly if the browser needs a different reachable address. The browser base URL is bundled at build time and must contain only the public service address. Restart Next.js, or rebuild production assets, after changing it. An explicitly empty browser base keeps the same-origin proxy fallback.

Listing and multipart control requests share the configured dataset base URL: `<base>/datasets` and `<base>/datasets/multipart/[action]`. This covers initiation, completion, and abort. No `/api` prefix is added. File bytes travel directly to the presigned storage URLs, which are used exactly as returned. Nest allows browser requests from localhost port 3000 by default; set the server’s `CLIENT_ORIGINS` to the deployed client origin or a comma-separated list of allowed origins when using another host or port. Same-origin rewrites remain available when no browser base URL is configured.

1. `POST /datasets/multipart/presigned-urls` with `{ fileName, fileSize, fileMimeType }` returns `{ datasetId, presignedUrls }`.
2. Upload consecutive **10 MiB** slices using `PUT` to each signed URL, in order. `DATASET_PART_SIZE` matches the server’s `DatasetChunkSize`; update both together if the server contract changes. The server currently does not include part size in its response.
3. Preserve every returned `ETag` (including quotes) and `POST /datasets/multipart/complete` with `{ datasetId, parts: [{ partNumber: 1, etag }] }`. Only confirmed completion marks a file as uploaded. The server handles subsequent processing.
4. Failed or canceled transfers call `POST /datasets/multipart/abort` with `{ datasetId }`, using a separate cleanup request. Cleanup failures are surfaced. Initiation finishes before cancellation so the client can obtain the ID to abort; final completion is treated as a commit and is not interrupted. Interrupted tabs or ambiguous network failures may still need server-side cleanup.

The storage bucket must allow browser `PUT` requests from the client’s origin and **expose the `ETag` response header**. Configure bucket CORS for the deployed client origin; otherwise direct uploads or reading ETags will fail. Multipart requests use raw blob slices, not `FormData`, and do not forward application credentials to storage. Progress advances after each acknowledged part. Transfers run one file and one part at a time, with bounded request timeouts.

## Dataset storage

After server completion, the library entry (including the server dataset ID) and a preview copy persist in IndexedDB. Failure to save a local preview does not undo a successful server upload. Supported formats are PDF (`.pdf`), MP4 (`.mp4`), WebM (`.webm`), and QuickTime (`.mov`), up to 20 MB per file. Upload validation checks the extension, MIME type when supplied (empty or generic binary types use header validation), and a basic file/container header. These checks do not fully parse a document or verify video codecs. Cached blobs use the format’s MIME type so files without a browser-provided type still preview correctly. Duplicate detection uses filename, size, and last-modified time.

The file list comes from `GET <base>/datasets?page=1&take=10&search=...` with `Accept: application/json`, using the same base URL as multipart uploads. With an empty base, a rewrite directs JSON requests to the internal proxy while normal HTML navigation still opens the dataset manager; these responses vary by `Accept`. It uses the server’s `{ data, meta }` pagination contract (`total`, `currentPage`, `lastPage`, `perPage`, `prev`, `next`) and newest-first ordering. Search is debounced by 300 ms and resets pagination; stale requests are canceled. Refresh reloads the current page, including fresh signed preview links. Successful uploads refresh page 1 of the current search. The sidebar and chatbot show the last known unfiltered server total rather than the current page size.

Server records provide `id`, `fileName`, `fileSize` (bytes), `createdAt`, `type`, and optional `src`. A fresh browser can therefore list file sizes and preview PDFs/videos without a local copy. The file-size column always uses the server’s nonnegative integer byte count, formatted as KB or MB, even when a cached copy exists or is removed. Local previews are merged only by server dataset ID and are preferred when available. The local storage card counts cached blob bytes, not remote storage usage. Records without a signed URL or cached copy show “Preview unavailable” and cannot be opened; the current API does not distinguish unfinished uploads from signing failures. Refresh to retry.

Deletion uses `DELETE <base>/datasets/:datasetId` with the same configured dataset base URL. With an empty base, a rewrite forwards the request through the internal delete proxy. Each row supports deletion, including server-only entries, and selection supports bulk deletion on the current page. The confirmation dialog identifies server deletion. Successful responses remove local preview copies and refresh the server list and totals; pagination moves back when the last page becomes empty. Failed deletions remain available for retry, and bulk results report partial failures. Local cache cleanup failures are reported separately from confirmed server deletion. Storage-object cleanup is owned by the server’s deletion implementation.

Clearing browser data alone does not delete server records. Previous local-only entries stay cached but are not mixed into the server results; choosing the same file again uploads it and replaces its cached entry after completion.

## Connect the chatbot

The browser posts to `/chat`, which rewrites to the internal chat proxy. Set `CHAT_API_URL` in `client/.env.local` to your chat service's POST endpoint. Optionally set `CHAT_API_KEY` for a server-side bearer token. Restart Next.js after changing environment variables.

The proxy sends JSON shaped as `{ "messages": [{ "role": "user", "content": "Hello" }] }` and expects `{ "message": "The assistant’s reply" }`. Roles can be `user` or `assistant`. Credentials stay on the Next.js server. Until configured, the UI displays a connection message and retains the draft for retry. Dataset uploads use the server’s processing pipeline; connecting chatbot retrieval remains separate. Conversations last for the current page session.

## UI

The interface uses native CSS, a charcoal palette, muted green accents, no gradients, inline SVG icons, and locally bundled Geist fonts, so builds do not need Google Fonts access. Dialogs use native browser focus management. Mobile navigation, keyboard focus styles, a skip link, and reduced-motion support are included.
