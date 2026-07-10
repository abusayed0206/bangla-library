# AGENTS.md — বাংলা লাইব্রেরি (Bangla Library)

This file tells any coding agent (Claude Code, Cursor, Copilot, or a human following the same rules) how to work on this repository. It is the contract for **how** work gets done, not **what** gets done — the "what" lives in `IMPLEMENTATION.md`.

Read this file in full before writing code. If something here conflicts with a later instruction from the user in a single session, the user's explicit instruction wins for that session only — do not silently carry the exception forward into future work.

---

## 1. Project summary

- **Name:** বাংলা লাইব্রেরি (Bangla Library)
- **What it is:** A Windows desktop app (Tauri) that lets people browse, download, and read Bengali public-domain books from Bengali Wikisource.
- **Data source:** A static, read-only JSON + EPUB API described in `API.md` (base URL `https://bdlit.sayed.app`). No auth, no rate limits, no server-side state — the client owns all state (cache, progress, bookmarks).
- **Core promise to the user:** the app works fully offline after first sync. Network is only ever touched to *check for updates* or *fetch content on demand* — never to render the UI or open an already-cached book.

---

## 2. Tech stack (fixed — do not swap frameworks without being asked)

| Layer | Choice | Notes |
|---|---|---|
| Shell | **Tauri 2.x** | Windows target primarily; keep code portable to macOS/Linux where free |
| Backend | **Rust** (Tauri commands) | All filesystem, SQLite, HTTP, hashing, network-check logic lives here |
| Frontend | **TypeScript, vanilla** (no React/Vue/Svelte unless the user explicitly asks) | DOM built with small typed modules; use `Vite` as the bundler since it's the Tauri default |
| DB | **SQLite** via `rusqlite` (bundled) | One local file, created on first run; see `IMPLEMENTATION.md` §2 for schema |
| HTTP client | Rust `reqwest` (backend) — **frontend never calls the API directly**; it always goes through a Tauri command | Keeps caching/hashing/offline logic in one place, testable, and avoids CORS/webview quirks entirely |
| EPUB rendering | `epub.js` inside the webview | Load blob via Tauri's `convertFileSrc` / `asset` protocol from the local cache, not from network |
| Styling | Plain CSS with CSS custom properties for theming | No Tailwind/UI kit unless requested — keep the bundle small and the UI easy for future agents to reason about |

**Do not introduce a new dependency** (Rust crate or npm package) without checking it's actively maintained and its license is compatible (MIT/Apache-2.0/BSD preferred). State the addition and why in the PR/commit description.

---

## 3. Before writing any code: check current docs

Agent knowledge of fast-moving tools (Tauri APIs, Rust crates, npm packages) goes stale. Before implementing anything that touches one of the items below, **verify current syntax/version first** — do not rely on memorized APIs.

- **Tauri APIs** (commands, `invoke`, `fs`, `dialog`, `updater`, permissions/capabilities system, `convertFileSrc`): check the official Tauri v2 docs (`https://v2.tauri.app`) or, if a `context7`-style documentation tool is available in the environment, query it for `tauri` before writing plugin/permission config. Tauri 2's capability/permission system changed significantly from v1 — never assume v1 syntax works.
- **Rust crates** (`rusqlite`, `reqwest`, `sha2`, `serde`, `tokio`): check crates.io for the current major version and any breaking changes before pinning a version in `Cargo.toml`.
- **npm packages** (`epub.js`, `vite`, any TS types): check npmjs.com for current version and README before adding to `package.json`.
- If no live-docs tool is available, say so explicitly in your response, use the version already pinned in the project's lockfiles if present, and flag the assumption clearly rather than guessing silently.

**Rule of thumb:** if you're about to write a Tauri permission/capability JSON block, a `rusqlite` migration, or an `epub.js` theming call from memory alone — stop and verify first. These are exactly the APIs that change between major versions.

---

## 4. Non-negotiable behavioral rules for this app

These come directly from product requirements. An agent must not "optimize away" any of these:

1. **Offline-first.** After the first successful sync, the app must be fully usable (browse catalog, open cached books, read, bookmark) with zero network access. Network is opt-in per action when data isn't cached.
2. **First run does an internet check; later runs do not, by default.** On first launch, the app must reach the internet to build the initial cache (SQLite + catalog JSON + manifest). On every subsequent launch, it loads from the local SQLite/cache immediately and does **not** block on a network call. It may do a silent, non-blocking background check for a new `manifest.json` (see `IMPLEMENTATION.md` §4), but this must never delay the UI from becoming usable.
3. **No silent failures on missing network.** Any user action that *requires* the network (first sync, downloading a book not yet cached, checking for catalog updates) but has no connection must show a clear modal/toast: "No internet connection — connect to continue." Never fail silently or hang.
4. **Reading progress must survive catalog updates**, *except* for the specific book that changed. Progress is keyed to `(book_id, sha256)`. If a cached book's `sha256` in the new catalog differs from the sha256 the reading-progress row was saved against, **only that book's** progress is invalidated (and the user should be told why, e.g. "This book was updated by Wikisource contributors — your reading position was reset"). All other books' progress must remain untouched by any sync.
5. **Content integrity.** Every downloaded EPUB must be checked against `sha256` in the catalog after download. If it doesn't match, treat the download as failed, don't cache it, and let the user retry.
6. **Never require the network for something already cached.** Opening a book, changing a theme, changing a font, browsing by author/category, searching — all local operations, always.
7. **Attribution is not optional.** Per `API.md` §6 (CC BY-SA 3.0), any "share" or "export" feature must include the compliant attribution line (title, author, source URL, license, "Transcribed by Bengali Wikisource contributors").

---

## 5. Repository conventions

```
bangla-library/
├── src/                      # TypeScript frontend (vanilla, modular)
│   ├── main.ts
│   ├── ui/                   # DOM builders per screen (catalog, reader, settings…)
│   ├── state/                # small typed store(s), no framework
│   ├── theme/                # theme + font switching logic
│   └── styles/
├── src-tauri/
│   ├── src/
│   │   ├── main.rs
│   │   ├── commands/         # one file per command group (sync.rs, db.rs, download.rs, network.rs)
│   │   ├── db/                # schema + migrations + queries
│   │   └── models.rs
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── capabilities/          # Tauri v2 permission files
├── assets/
│   ├── fonts/                 # bundled Bangla fonts (Noto Sans/Serif Bengali + user's fonts)
│   └── logo/                  # generated + source logo assets
├── tools/
│   └── generate_logo.py       # offline python script, see IMPLEMENTATION.md §13
├── AGENTS.md
├── IMPLEMENTATION.md
└── API.md
```

- **Naming:** `snake_case` for Rust, `camelCase` for TypeScript, `kebab-case` for file names except Rust modules.
- **Commands:** every Tauri command is one clear verb: `sync_catalog`, `get_books`, `download_book`, `check_internet`, `save_progress`, `add_bookmark`. Keep them thin — business logic lives in `db/` or a service module, not inline in the command handler.
- **Errors:** Rust commands return `Result<T, String>` (or a typed error enum serialized to string) — never `unwrap()`/`panic!()` in a command handler. Frontend always handles the error branch (toast/modal), never assumes success.
- **No dead network calls:** grep for `fetch(` or `reqwest::` before submitting a change; every network call must have an offline fallback path or explicit user-triggered gate.

---

## 6. Working checklist for any new feature

Before marking a feature "done," confirm:

- [ ] Does it work with the network off (after first sync)? Tested, not assumed.
- [ ] If it needs network and there is none, does the user see a clear, non-blocking message?
- [ ] Does it touch reading progress or bookmarks? If so, does it respect the sha256-scoped invalidation rule (§4.4)?
- [ ] Does it touch cached files? If so, is there a sha256/integrity check?
- [ ] Did you check current docs for any Tauri/Rust/npm API you weren't 100% sure of (§3)?
- [ ] Does it respect the existing theme/font system rather than hardcoding colors or fonts?
- [ ] Is attribution preserved wherever book content/metadata is displayed or exported?

---

## 7. What NOT to do

- Don't add a frontend framework (React/Vue/Svelte) unless asked.
- Don't call `bdlit.sayed.app` directly from the webview/frontend — always go through a Tauri command.
- Don't hardcode hex colors for theme-able UI — use CSS variables defined in the theme module.
- Don't silently drop reading progress or bookmarks on any sync — only the sha256-invalidation path in §4.4 may reset progress, and only for the affected book.
- Don't assume schema_version 3 forever — check `manifest.schema_version` on every sync and warn (don't crash) if it's higher than the version this client was built against.
- Don't reproduce book text outside the EPUB reader (no re-hosting, no bulk re-export of copyrighted-adjacent content) — this app displays/reads books, it doesn't republish them elsewhere.

---

## 8. Reference documents

- `API.md` — the data source contract (endpoints, schemas, discovery flow, license).
- `IMPLEMENTATION.md` — the ordered build plan, SQLite schema, and detailed logic for every feature.
- Tauri v2 docs: `https://v2.tauri.app`
- `rusqlite`: crates.io
- `epub.js`: `https://github.com/futurepress/epub.js`
