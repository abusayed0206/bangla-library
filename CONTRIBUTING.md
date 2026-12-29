# Contributing

Bug reports, ideas and pull requests are welcome, in Bangla or English. For a larger change, please [open an issue](https://github.com/abusayed0206/bangla-library/issues) first.

## Run the app

Tauri 2 (Rust) with plain TypeScript and Vite. You need Node.js 24, Rust 1.99, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system.

```sh
npm ci
npm run dev          # the pages in a browser, with a stand-in for the Rust side
npm run tauri dev    # the app
npm test
```

| Folder | Content |
|---|---|
| `*.html`, `src/` | Pages, reader and styles |
| `src-tauri/` | Downloads, places, bookmarks and settings |
| `public/catalog.json` | The catalog shown before the first sync. `npm run catalog` gets the newest one |
| `qa/` | Tests that use the finished app on each platform |
| `scripts/` | Checks, and the Android project, which is generated and not committed |
| `fastlane/`, `docs/listings/` | Store texts and checklists |

The app ID is `app.sayed.banglalibrary`. The Microsoft Store package keeps its first ID, `abusayed.dev.BanglaLibrary`, because a published ID cannot change. On Windows the data folder is still `%APPDATA%\bangla-library`, so people who come from version 0.1 keep their books, places and bookmarks.

## Before a pull request

Run `npm test` and `npx tsc --noEmit`. GitHub then checks the Rust code and the tests on Linux and Windows.

Making a release is described in [docs/RELEASING.md](docs/RELEASING.md).
