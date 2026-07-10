# IMPLEMENTATION.md — বাংলা লাইব্রেরি Build Plan

Ordered, detailed implementation plan. Each phase builds on the previous one. Follow `AGENTS.md` conventions throughout. This assumes Windows as the primary target via Tauri, but nothing here is Windows-only except packaging (§15).

---

## 0. Bootstrap

1. `npm create tauri-app@latest` → choose **TypeScript**, **vanilla** frontend, **Vite** bundler.
2. Add Rust deps to `src-tauri/Cargo.toml` (verify current versions on crates.io first, per `AGENTS.md` §3):
   - `rusqlite` (with `bundled` feature — ships its own SQLite, no system dependency)
   - `reqwest` (features: `json`, `stream`)
   - `serde`, `serde_json`
   - `sha2` (sha256 verification)
   - `tokio` (async runtime, `full` or minimal features as needed)
   - `dirs` (to find the OS app-data directory for the DB + cache)
3. Add Tauri v2 capability entries for: `fs` (scoped to app data dir + downloads), `dialog` (open/save), `shell` (only if "open in browser" for share links is needed), `http` is **not** needed on the frontend since all HTTP goes through Rust commands.
4. Decide app data locations (Windows): use `dirs::data_dir()` → `%APPDATA%/bangla-library/`
   - `bangla-library.sqlite3` — the database
   - `cache/epubs/{id}.epub` — cached book files
   - `cache/authors/{author_id}.jpg` — cached author photos
   - `cache/catalog/*.json` — last-known-good raw catalog JSON (belt-and-suspenders backup of what's in SQLite)

---

## 1. Data flow overview

```
Rust backend                              TypeScript frontend
─────────────                             ───────────────────
check_internet()  ───────────────────────▶ shown as connectivity badge
sync_catalog()    ── HTTP (reqwest) ──▶ manifest/index/authors/categories
                  ── writes ──▶ SQLite
get_books()/get_authors()/get_categories() ◀── local SQLite reads, no network
download_book(id) ── HTTP ──▶ EPUB bytes ── sha256 verify ── write to cache/epubs/
save_progress(book_id, cfi, sha256)  ── writes ──▶ SQLite
get_progress(book_id)               ◀── SQLite read
add_bookmark / list_bookmarks       ── SQLite
```

The frontend **never** calls `bdlit.sayed.app` directly. Every network touchpoint is a Tauri command, so caching, hashing, and offline-fallback logic lives in one place and is unit-testable in Rust.

---

## 2. SQLite schema

Run once on first launch (`CREATE TABLE IF NOT EXISTS…`), then version with a simple `PRAGMA user_version` migration pattern.

```sql
-- Catalog metadata (singleton row, id = 1)
CREATE TABLE catalog_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  schema_version INTEGER NOT NULL,
  generated_at TEXT NOT NULL,
  book_count INTEGER NOT NULL,
  author_count INTEGER NOT NULL,
  category_count INTEGER NOT NULL,
  last_synced_at TEXT NOT NULL
);

CREATE TABLE authors (
  id TEXT PRIMARY KEY,             -- wikidata id, e.g. Q7241
  name TEXT NOT NULL,
  default_sort TEXT,
  birth_year TEXT,
  death_year TEXT,
  occupations TEXT,                -- JSON array as text
  wikipedia_url TEXT,
  author_page TEXT,
  photo_path TEXT,                 -- relative path in local cache, once downloaded
  photo_remote_path TEXT            -- "authors/Q7241.jpg" from authors.json
);

CREATE TABLE categories (
  name TEXT PRIMARY KEY
);

CREATE TABLE books (
  id TEXT PRIMARY KEY,             -- stable pageid
  title TEXT NOT NULL,
  revid INTEGER,
  proofread_status TEXT,
  size_bytes INTEGER,
  sha256 TEXT NOT NULL,
  download_url_template TEXT,      -- with {format} placeholder
  author_id TEXT REFERENCES authors(id),
  author TEXT,
  translator TEXT,
  publish_year TEXT,
  wikidata_id TEXT,
  source_url TEXT,                 -- derived: bn.wikisource.org/wiki/<title>
  cached_epub_path TEXT,            -- NULL until downloaded
  cached_sha256 TEXT                -- sha256 of the file actually on disk, once downloaded
);

CREATE TABLE book_categories (      -- many-to-many
  book_id TEXT REFERENCES books(id),
  category_name TEXT REFERENCES categories(name),
  PRIMARY KEY (book_id, category_name)
);

CREATE TABLE bookmarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id TEXT REFERENCES books(id),
  cfi TEXT NOT NULL,                -- epub.js CFI location
  label TEXT,                       -- optional user note / auto snippet
  created_at TEXT NOT NULL
);

CREATE TABLE reading_progress (
  book_id TEXT PRIMARY KEY REFERENCES books(id),
  cfi TEXT NOT NULL,                -- last read location
  percent REAL,                     -- for display in catalog list
  sha256_at_save TEXT NOT NULL,     -- the book's sha256 when this progress was saved
  updated_at TEXT NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL               -- JSON-encoded; theme, font, download prefs, etc.
);
```

**Why `sha256_at_save` on `reading_progress`:** this is the mechanism behind requirement §4.4 in `AGENTS.md`. On every sync, compare `books.sha256` (new) to `reading_progress.sha256_at_save` (old) for that `book_id` only. Mismatch → delete/flag that one row and notify the user. Match → leave untouched. No other book's row is touched by a sync, ever.

---

## 3. Sync engine (`sync_catalog` command)

```
1. GET /catalog/manifest.json
2. Compare manifest.generated_at to catalog_meta.generated_at (local)
   - unchanged → done, no further requests. Update last_synced_at only.
   - changed (or first run, table empty) → continue
3. Check manifest.schema_version:
   - if > version this build understands → warn user "catalog format updated,
     please update the app", do NOT attempt to parse (avoid corrupting local data)
   - if <= known version → continue
4. GET index.json, authors.json, categories.json (can run concurrently)
5. Begin a single SQLite transaction:
   a. For each book in index.json:
      - upsert into `books` by id
      - if an existing row's sha256 differs from the incoming one:
          -> mark reading_progress for that book_id as stale (see §10)
      - upsert book_categories rows
   b. Upsert authors, categories tables
   c. Update catalog_meta (schema_version, generated_at, counts, last_synced_at = now)
6. Commit transaction
7. Return a summary to the frontend: books added/updated/removed, any books whose
   progress was reset, so the UI can show a small "catalog updated" toast.
```

Books removed from a new `index.json` (rare, but the schema allows removal) should NOT be deleted from local SQLite/cache if the user has them downloaded — mark them `removed_from_catalog = true` (add this column) so they remain readable offline but are hidden from "browse" default views.

---

## 4. First-run vs. subsequent-run behavior

**First run (no local SQLite / `catalog_meta` empty):**
1. Call `check_internet()` (see §5). If offline → show a blocking "Connect to the internet to set up your library for the first time" screen with a retry button. This is the *only* screen allowed to block on connectivity.
2. If online → run full `sync_catalog()`, show a progress indicator (fetching manifest → index → authors → categories).
3. Create the SQLite file and schema if it doesn't exist yet, before the sync writes to it.

**Every subsequent run:**
1. Open existing SQLite immediately, read `catalog_meta` + `books`/`authors`/`categories` into the UI. **No network call is awaited before the UI renders.**
2. Optionally, in the background (non-blocking, e.g. a fire-and-forget task), call `check_internet()` and, if online, silently re-check `manifest.json` `generated_at`. If it changed, run the sync and show a dismissible "Library updated — N new books" toast when it finishes. If offline, do nothing and don't bother the user.
3. Any user action that explicitly requires network (download a book not cached, manual "Check for updates" button, download full catalog) calls `check_internet()` first:
   - online → proceed
   - offline → show the "No internet connection" modal described in `AGENTS.md` §4.3, and don't attempt the action.

---

## 5. Internet connectivity check (`check_internet` command)

- Implementation: a short-timeout (e.g. 3s) `HEAD` or `GET` request to `https://bdlit.sayed.app/catalog/manifest.json` (this doubles as "is our specific service reachable," which is more useful than pinging a generic host).
- Fallback: if that fails, don't retry against unrelated hosts — the app only cares whether *its* API is reachable.
- Expose as a Tauri command returning a simple boolean/enum (`Online`, `Offline`), cheap enough to call on demand rather than polling continuously in the background (polling wastes battery/network on a laptop for no benefit, since offline-first is the default posture anyway).
- Frontend: show a small, unobtrusive status dot in the UI (green/red) that updates whenever a connectivity check runs (first run, manual refresh, or a download attempt) — don't run it on a timer.

---

## 5a. Custom flag palette (design tokens)

Bangladesh's flag: dark green field, red disc. Base tokens (from the app name's implied branding, pair with a light/dark theme system in §7):

```css
:root {
  --bd-green: #006A4E;      /* flag field */
  --bd-green-dark: #00543E;
  --bd-red: #F42A41;        /* flag disc */
  --bd-cream: #FFF8F0;      /* warm off-white, paper-like, good for reading */
  --bd-ink: #17211C;        /* near-black with a green undertone, for text */
}
```
Use `--bd-green` as the primary brand/accent color (nav, active states, primary buttons) and `--bd-red` sparingly as a secondary accent (badges, "new," progress indicators, download button) — not as a base background, since large red areas read as "error" in most UI conventions.

---

## 6. Catalog browsing (local only)

- On load, build three in-memory indices from the SQLite read (or query SQLite directly per view — with 618 books, either is fast; direct SQL queries with indices on `author_id` and `book_categories.category_name` are simplest and keep memory low):
  - **All books** view — sortable by title, publish_year, proofread_status.
  - **By author** — author list → click → their `book_ids`.
  - **By category** — category list → click → its `book_ids`.
  - **Search** — simple substring match over `title`/`author` (SQLite `LIKE` with a normalized/lowercased column, or a small in-memory Fuse.js-style fuzzy search if `LIKE` proves too rigid for Bengali text — evaluate once real data is in).
- Every list item shows: title, author, proofread_status badge, cached/not-cached icon, reading-progress bar if any.

---

## 7. Theme system

- Themes are pure CSS variable sets swapped at the `:root` (or a `data-theme` attribute) level — no CSS-in-JS needed for a vanilla app.
- Ship at least: **Light** (cream background, ink text, green/red accents from §5a), **Dark** (deep green-black background, cream text, same accents), and optionally **Sepia** (classic e-reader warm tone) for the reading view specifically.
- Persist choice in `settings` table (`key = "theme"`).
- Apply the same theme variables inside the `epub.js` rendition via `rendition.themes.register(...)` so the reader matches the shell, not just the chrome around it.

---

## 8. Font switching feature

- Bundle fonts from the user-provided fonts folder (see `/assets/fonts/`) plus **Noto Sans Bengali** and **Noto Serif Bengali** as safe defaults (per `API.md` §5, EPUBs ship no embedded fonts).
- Settings UI: a font picker (sans/serif toggle + specific family dropdown) and a size slider, stored in `settings` (`key = "reader_font"`, `key = "reader_font_size"`).
- Apply via `epub.js` theme registration, same mechanism as `API.md`'s example:
  ```js
  rendition.themes.register('user-font', { body: { 'font-family': `"${fontFamily}", sans-serif` } });
  rendition.themes.select('user-font');
  rendition.themes.fontSize(`${fontSizePercent}%`);
  ```
- Font changes are chrome-only settings — never require network, never touch the SQLite `books` table.

---

## 9. Bookmarks system

- A bookmark = `(book_id, cfi, label, created_at)`. `cfi` is the EPUB canonical fragment identifier from `epub.js`'s current location — this is stable across app restarts and independent of pixel/page layout.
- UI: a "bookmark" icon in the reader toolbar adds the current CFI; a bookmarks panel per book lists them, jump-on-click.
- Bookmarks are **not** invalidated by catalog sync — only reading *progress* has the sha256-scoped reset rule (§10). A bookmark inside a book whose text changed might point to a slightly different passage after a re-download, which is an acceptable, disclosed tradeoff (mention this once in the UI, e.g. a tooltip: "bookmarks may shift slightly if this book is later revised by Wikisource").

---

## 10. Reading progress — update-safe by design

This is the trickiest requirement; implement it exactly as follows.

- **Save:** every time the reader fires a location-changed event (throttled, e.g. every few seconds or on pause/navigate-away), upsert into `reading_progress`: `cfi`, `percent`, `sha256_at_save = books.sha256 (current value for this book)`, `updated_at = now`.
- **Sync-time check (inside the `sync_catalog` transaction, §3):** for every book whose incoming `sha256` differs from the value currently stored in `books.sha256`:
  1. Update `books.sha256` to the new value (and any other changed fields).
  2. If a `reading_progress` row exists for that `book_id`, delete it (or mark it `stale = true` and keep it for one release cycle if you want an "undo"/audit trail — simplest is delete).
  3. Add that `book_id`/title to the sync summary returned to the frontend as "progress reset due to update."
  4. Also delete/invalidate the cached EPUB file for that book (`books.cached_epub_path` → NULL) since the on-disk file no longer matches the catalog's sha256 — the old cached file is stale content, not just a stale pointer. Re-download on next open.
- **Everything else untouched:** books whose `sha256` didn't change keep their `reading_progress` row, their cached file, and their bookmarks exactly as they were — a sync never has a global "wipe progress" side effect, only this narrow, per-book, content-hash-triggered one.
- **User messaging:** show, once, a small dismissible list ("These books were updated and your reading position was reset: …") rather than a silent loss.

---

## 11. Downloading books (individual + full catalog)

- **Individual book:** `download_book(id, format)` command.
  1. `check_internet()` — if offline, show the modal.
  2. Build the URL from `books.download_url_template`, substituting `{format}` (`epub-3` default; also support `pdf`, `mobi`, `txt` per `API.md` — expose a format dropdown next to the download button).
  3. Stream to a temp file, compute sha256 while streaming (avoid double-read).
  4. Compare to `books.sha256` (only meaningful for the `epub-3` format, since that's what the catalog hash is computed against — for `pdf`/`mobi`/`txt`, skip the hash check and just verify a non-zero, non-error response, and note in the UI that integrity-checking only applies to the EPUB format).
  5. On success, move temp file into `cache/epubs/{id}.epub` (or `cache/exports/{id}.{format}` for alternate formats), update `books.cached_epub_path` and `cached_sha256`.
  6. On mismatch, delete the temp file, surface a retry option — don't cache a corrupt file.
- **Full catalog download:** a settings/catalog action that iterates all books not yet cached, respects the same per-book flow, and shows an aggregate progress bar (`n of 618 downloaded`, total MB, pause/resume/cancel). Run downloads with a small concurrency limit (e.g. 3–4 at a time) rather than serially or unbounded, to be network-friendly and give responsive progress feedback.
- **Update detection for cached books:** in the sync summary (§10), any book whose sha256 changed and had a cached file is flagged as "needs re-download" in the UI (icon), rather than being silently re-fetched — respect user's control over bandwidth/storage, except the stale file itself is removed as described in §10.4 so it's never served as if it were current.

---

## 12. Share / export / attribution

- "Share" on a book produces the CC BY-SA-compliant attribution block from `API.md` §6, pre-filled with that book's `title`, `author`, derived `source_url` (`https://bn.wikisource.org/wiki/` + title with spaces → underscores), and the fixed license line — copyable to clipboard, plus a native OS share sheet call if available in Tauri v2's `dialog`/`shell` plugins (verify current plugin capability names before wiring this up, per `AGENTS.md` §3).
- Also allow "Copy source link" (just the wikisource URL) as a lighter-weight action separate from the full attribution block.
- Exporting to `pdf`/`mobi`/`txt` reuses the download flow (§11) with the `download_url_template`; label these downloads clearly as "via ws-export" so users understand they're fetched fresh from the upstream conversion service rather than the cached EPUB.

---

## 13. Logo generation (Python, offline, uses bundled Bangla font)

Goal: regenerate a logo similar to the existing one, using a Bangla font from the user's font folder, in the Bangladesh-flag-inspired palette (§5a).

- Script location: `tools/generate_logo.py`.
- Dependencies: `Pillow` only (no network).
- Inputs (edit constants at top of script, or pass as CLI args):
  - `FONT_PATH` — path to a `.ttf`/`.otf` from the user's fonts folder (a Bangla-capable font is required for "বাংলা" to render correctly; Noto Sans/Serif Bengali work if the user's own font doesn't cover all glyphs).
  - `TEXT` — `"বাংলা\nলাইব্রেরি"` by default (two lines).
  - Colors from §5a (`--bd-green` background circle, `--bd-cream` text, optional `--bd-red` accent dot/mark).
- Output: a set of PNGs at common sizes for Tauri/Windows packaging (`32x32`, `128x128`, `256x256`, `512x512`) plus a `.ico` (multi-resolution) for the Windows executable icon, written to `assets/logo/generated/`.
- The script is provided separately as `generate_logo.py` alongside this file — see the accompanying script for the exact implementation. It cannot be executed here since the actual font file and existing logo were not uploaded to this conversation; drop your font (from your fonts folder) and, optionally, your existing logo image (for the script's "similar composition" reference) into `assets/logo/source/` before running it locally.

---

## 14. Settings screen (rounds out phases 7–9)

- Theme picker (§7), font picker + size (§8), download preferences (auto-cache on first open? Wi-Fi-only toggle isn't very meaningful on desktop but keep the setting key reserved for a future laptop/metered-connection feature), "Check for catalog updates" manual button, "Download full catalog" entry point (§11), storage usage summary (cached books count + MB, clear cache button with a confirmation dialog that explains bookmarks/progress are unaffected — only downloaded files are removed).

---

## 15. Packaging (Windows)

- `tauri build` targets: `.msi` (via WiX) and/or `.exe` (NSIS) — check current Tauri v2 bundler docs for the exact `tauri.conf.json` `bundle` config keys, since bundler configuration has changed across Tauri versions (`AGENTS.md` §3).
- Set the generated `.ico` from §13 as `bundle.icon`.
- Code signing is optional for personal/small distribution but flagged here for later if this app is ever distributed publicly (SmartScreen warnings otherwise).

---

## 16. Suggested build order (milestones)

1. Bootstrap + SQLite schema + `check_internet` + first-run sync (phases 0–5) → app opens, shows real catalog data, works offline on 2nd launch.
2. Catalog browsing UI: all/author/category/search (phase 6).
3. Book download + EPUB reader + sha256 verification (phases 11, then reader wiring).
4. Theme + font systems (phases 7–8).
5. Bookmarks + reading progress with sha256-scoped invalidation (phases 9–10) — test explicitly by manually editing a book's sha256 in a mock catalog response and confirming only that book's progress resets.
6. Share/export/attribution (phase 12).
7. Logo + packaging polish (phases 13–15).
8. Anything beyond this (sync conflict UI polish, statistics, collections/shelves, etc.) is future work — keep this file updated as new phases are added.

---

## Appendix: full Tauri command list (for reference while wiring the frontend)

| Command | Purpose | Network? |
|---|---|---|
| `check_internet` | Boolean connectivity probe against the API host | Yes (tiny) |
| `sync_catalog` | Fetch manifest/index/authors/categories, upsert SQLite | Yes |
| `get_books` / `get_book(id)` | Read from SQLite | No |
| `get_authors` / `get_categories` | Read from SQLite | No |
| `search_books(query)` | SQLite query | No |
| `download_book(id, format)` | Stream EPUB/PDF/MOBI/TXT, verify, cache | Yes |
| `download_full_catalog()` | Bulk `download_book` with concurrency + progress events | Yes |
| `get_cache_status(id)` | Is this book cached, is it stale | No |
| `save_progress(book_id, cfi, percent)` | Upsert `reading_progress` | No |
| `get_progress(book_id)` | Read `reading_progress` | No |
| `add_bookmark` / `list_bookmarks` / `delete_bookmark` | CRUD on `bookmarks` | No |
| `get_settings` / `set_setting(key, value)` | CRUD on `settings` | No |
| `get_share_text(book_id)` | Build attribution block | No |
| `clear_cache()` | Delete cached EPUBs/photos, keep progress/bookmarks/settings | No |
