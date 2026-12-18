# StickyDiary

**StickyDiary** is a Brave-compatible (Chromium Manifest V3) sticky-note diary, OneNote-style tabbed notebook, Evernote-style web clipper, and Pocket-style offline read-later extension stored locally in IndexedDB (`Dexie`).

---

## Features

- **Tabbed Sticky-Note Board**: Full-width left-to-right CSS grid of sticky notes with folded corners, hover lift/tilt, Mac-style hidden-track hover scrollbars, and optional handwriting font toggle.
- **Two Separate Colour Concepts**:
  - **Importance Colours** tint the note card background (Critical 🔴, High 🟠, Medium 🟡, Low 🟢, Info 🔵, None ⚪ — all labels & colours editable in Settings).
  - **Bookmark Groups** use any user-defined colour (`ColorPicker`) for coloured dashboard tabs and the clickable `🔖` ribbon on each note.
- **Extensible Content Type Plugins**:
  - `text/markdown`: Open-source `react-markdown` + `remark-gfm` editor & side-by-side preview with interactive checklists (`- [ ]`), tables, web media URLs, and 5 MB local image attachments.
  - `text/html`: Rich WYSIWYG HTML document editor + HTML source toggle + `DOMPurify`-sanitized rendered preview.
  - `application/json`: Plain JSON editor with interactive JSON object tree display (2 levels expanded by default, deeper levels expandable on click).
  - `text/plain` & `image/*`: Plain text and image/media gallery notes.
  - Register additional document types via `registerContentPlugin` in `src/plugins/contentTypes.ts`.
- **80%+ Side-by-Side Editor**: Note editor drawer spans `84vw` with editor and live preview side by side, 500 ms debounced auto-save (`Saved ✓`), `Ctrl/Cmd+N` new note, and `Esc` close.
- **Evernote & Pocket Workflows**:
  - Right-click context menus (`Save selection`, `Save page`, `Save link`, `Save image`, `Save page for Read Later`) + 360 px toolbar popup (`Ctrl/Cmd+Shift+S`).
  - `@mozilla/readability` offline article extraction & Reader View drawer, duplicate URL detection, and Read Later filters (`Unread`, `Read`, `⭐ Favourites`).
  - `chrome.alarms` + `chrome.notifications` reminders.
- **Pure Dark & Custom Theme Studio**: True pure-dark theme (`#050507` base, no bright white panels in dark mode), Slate Dark, Light, and custom theme creator with global font family & font size (`12px–18px`).
- **Smart Triage (Optional Server Endpoint)**: Batch or single-note priority scoring, actionability detection, and group suggestion via `/api/decisions/triage` powered by Gemini Decision 2 (`gemini-decision-2`).
- **Atomic JSON Export & Import**: Versioned backup (`stickydiary-backup-YYYY-MM-DD.json`) validated with `zod` and restored inside a single Dexie transaction (`Merge skip-existing`, `Merge overwrite-newer`, `Replace all`).

---

## Install, Test & Build

```bash
npm install
npm run lint
npm test
npm run build
```

Running `npm run build` outputs a complete, loadable MV3 extension directory in `dist/` containing `manifest.json`, `dashboard.html`, `popup.html`, `background/service-worker.js`, `content/clipper.js`, and `icons/`.

To run the full-stack local development server (with `/api/decisions/triage`):

```bash
npm run dev
```

---

## How to Load the Unpacked Extension in Brave

1. Run `npm run build` to generate `dist/`.
2. Open Brave and navigate to `brave://extensions`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the `dist/` folder in this repository.
5. StickyDiary will open automatically on first install. Pin its toolbar icon for quick notes and web clipping (`Ctrl/Cmd+Shift+S`).

### Making StickyDiary Your Brave Home Button Page

Chromium extensions cannot reliably override the browser Home button without triggering store warnings, so StickyDiary intentionally avoids `chrome_settings_overrides`. To set StickyDiary as your Home button page:

1. Open StickyDiary **⚙️ Settings** and click **📋 Copy dashboard URL** (`chrome-extension://<extension-id>/dashboard.html`).
2. Open `brave://settings/appearance`.
3. Turn on **Show home button**, choose **Enter custom web address**, and paste the copied URL.

### New Tab Override Setting Note

Because `chrome_url_overrides.newtab` is declared statically in `manifest.json`, turning **OFF** `"➕ Use StickyDiary as the New Tab page"` in Settings causes `dashboard.html` to detect the New Tab context and show a minimal redirect card with an `"Open the Brave start page"` link.

---

## Export JSON Schema (`schemaVersion: 1`)

```json
{
  "app": "StickyDiary",
  "schemaVersion": 1,
  "exportedAt": "2026-12-18T12:00:00.000Z",
  "settings": {},
  "groups": [
    {
      "id": "uuid",
      "name": "Work",
      "color": "#1677ff",
      "order": 0,
      "createdAt": 0,
      "updatedAt": 0
    }
  ],
  "importanceLevels": [
    {
      "id": "critical",
      "label": "Critical",
      "glyph": "🔴",
      "color": "#ff4d4f",
      "rank": 1
    }
  ],
  "notes": [
    {
      "id": "uuid",
      "type": "note|clip|link",
      "contentType": "markdown|html|json|plain|image",
      "title": "",
      "body": "",
      "importanceId": "high",
      "groupId": "uuid|null",
      "tags": [],
      "pinned": false,
      "archived": false,
      "favourite": false,
      "read": false,
      "url": "",
      "favicon": "",
      "excerpt": "",
      "readingTimeMin": 0,
      "reminderAt": null,
      "order": 0,
      "createdAt": 0,
      "updatedAt": 0
    }
  ],
  "attachments": [
    {
      "id": "uuid",
      "noteId": "uuid",
      "name": "screenshot.png",
      "mimeType": "image/png",
      "size": 12345,
      "dataUrl": "data:image/png;base64,...",
      "createdAt": 0
    }
  ]
}
```

---

## Known Limitations & Future Ideas

- **Brave Internal Pages**: Browser security prevents content scripts (`Readability`) from running on `brave://`, `chrome://`, or extension pages; clipping those falls back to URL & tab title metadata.
- **Online Web Media**: External image URLs inside notes require an active internet connection; pasted/uploaded image attachments (up to 5 MB each) are stored locally in IndexedDB and work offline.
- **Future Ideas**: Encrypted peer-to-peer / WebDAV sync option, nested sub-notes, PDF clipping annotations, and keyboard-only command palette.
