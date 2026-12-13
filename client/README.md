# Folio client

A responsive dark workspace with two pages:

- `/` — chatbot with suggested prompts, message history, copy answers, keyboard submission, loading/error states, and new conversations.
- `/datasets` — PDF and video library with multi-file upload, drag and drop, search, sorting, previews/downloads, and individual or bulk deletion. Videos use a native player with controls; playback depends on browser codec support, with a download fallback.

Run from `client` with `bun run dev` (or `npm run dev`). Validate with `bun run lint`, `bunx tsc --noEmit`, and `bun run build`.

## Dataset storage

Files persist in IndexedDB in the current browser on the current device. Clearing browser data removes them. Supported formats are PDF (`.pdf`), MP4 (`.mp4`), WebM (`.webm`), and QuickTime (`.mov`), up to 20 MB per file. Upload validation checks the extension, MIME type when supplied (empty or generic binary types use header validation), and a basic file/container header. These checks do not fully parse a document or verify video codecs. Stored blobs use the format’s MIME type so files without a browser-provided type still preview correctly. Duplicate detection uses filename, size, and last-modified time. Existing PDF entries remain compatible. Files are not uploaded to the Nest server or indexed for retrieval yet; its current dataset API has no listing or deletion endpoints.

## Connect the chatbot

Set `CHAT_API_URL` in `client/.env.local` to your chat service's POST endpoint. Optionally set `CHAT_API_KEY` for a server-side bearer token. Restart Next.js after changing environment variables.

The proxy sends JSON shaped as `{ "messages": [{ "role": "user", "content": "Hello" }] }` and expects `{ "message": "The assistant’s reply" }`. Roles can be `user` or `assistant`. Credentials stay on the Next.js server. Until configured, the UI displays a connection message and retains the draft for retry. Local PDFs and videos are not sent to the chat service; retrieval, video processing, and server dataset storage need to be connected separately. Conversations last for the current page session.

## UI

The interface uses native CSS, a charcoal palette, muted green accents, no gradients, inline SVG icons, and locally bundled Geist fonts, so builds do not need Google Fonts access. Dialogs use native browser focus management. Mobile navigation, keyboard focus styles, a skip link, and reduced-motion support are included.
