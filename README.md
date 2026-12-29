<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="Bangla Library icon" width="128">
</p>

<h1 align="center">Bangla Library (বাংলা লাইব্রেরি)</h1>

<p align="center">
  Read more than 650 classic Bangla books, online and offline.<br>
  Free, with no ads, no account and no tracking.
</p>

<p align="center">
  <a href="https://github.com/abusayed0206/bangla-library/actions/workflows/ci.yml"><img src="https://github.com/abusayed0206/bangla-library/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="https://github.com/abusayed0206/bangla-library/releases/latest"><img src="https://img.shields.io/github/v/release/abusayed0206/bangla-library?color=006a4e" alt="Latest version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-f42a41" alt="Code licence: MIT"></a>
</p>

- **Read online:** [bangla-library.sayed.app](https://bangla-library.sayed.app)
- **Privacy policy:** [PRIVACY.md](PRIVACY.md)
- **Maintainer:** Sayed, [sayed.app](https://sayed.app)
- **Help:** [hello@sayed.app](mailto:hello@sayed.app)

## Get the app

| Device | Download |
|---|---|
| Windows 10 and 11 | <a href="https://apps.microsoft.com/detail/9NJ4LPWFW5RR"><img src="https://get.microsoft.com/images/en-us%20dark.svg" width="150" alt="Get it from Microsoft"></a><br>or the [installer (`.exe`)](https://github.com/abusayed0206/bangla-library/releases/latest) |
| Android 7 and later | [APK](https://github.com/abusayed0206/bangla-library/releases/latest) |
| Linux | [`.deb`, `.rpm` or `.AppImage`](https://github.com/abusayed0206/bangla-library/releases/latest) |
| macOS 13.3 and later | [`.dmg` for Apple Silicon or Intel](https://github.com/abusayed0206/bangla-library/releases/latest) |
| Google Play | Coming soon |

## Features

- Scroll through a book, or turn one or two pages at a time, also in full screen
- Nine Bangla fonts, any text size, and day, paper and night colours
- Your place in every book, and bookmarks with names
- Search in Bangla or English, and browse by type, decade and author
- Opening lines, chapters and reading time before you start
- Download one book or all of them and read without internet
- Save a book as EPUB
- New versions: the stores update the app. Everywhere else it tells you, and on Windows, macOS and the AppImage it also installs them

## Development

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

## Releasing

1. Set the same version in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `src-tauri/Cargo.lock`, the matching `versionCode` in `src-tauri/tauri.android.conf.json` (1.2.3 is 1002003), and the day in `src/release.ts`. `node scripts/check-version.mjs` checks them.
2. Run the **Release** workflow by hand on `main`. It builds and tries every package without publishing.
3. Push a tag such as `v0.2.0`. The workflow prepares one draft release:

| Platform | Files |
|---|---|
| Windows x64 | NSIS installer, `.msixbundle` for the Store |
| Linux x64 and arm64 | `.deb`, `.rpm`, `.AppImage` |
| macOS | one `.dmg` for Apple Silicon, one for Intel, and an `.app.tar.gz` of each for the updater |
| Android | signed `.apk`, `.aab` for Google Play |
| All | `latest.json` for the updater, `SHA256SUMS.txt` |

4. Upload the `.msixbundle` in Partner Center and the `.aab` in Play Console. See [docs/listings](docs/listings/README.md).

### Updater

`TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` sign every package that the app may install by itself. The public half is in `src-tauri/tauri.conf.json`. Without the private key no installed app can ever update itself again, so keep a backup.

### Android signing

A tagged release needs five repository secrets, `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `PLAY_UPLOAD_KEYSTORE_BASE64` and `PLAY_UPLOAD_PASSWORD`, and the variable `ANDROID_CERT_SHA256`, the public fingerprint of the signing key. A run by hand works without them and makes an APK that is only for trying.

In Play App Signing, provide your own app signing key **before the first open test or production release**. Otherwise people cannot switch between the Play version and the APK.

### Opening the macOS app

The app is not notarized by Apple. Try to open it once, then go to **System Settings > Privacy & Security** and choose **Open Anyway**.

## Source of the books

The books and the catalog are made by [abusayed0206/wikisource](https://github.com/abusayed0206/wikisource) from [Bengali Wikisource](https://bn.wikisource.org), once a month. The app is independent and not affiliated with the Wikimedia Foundation.

## Licence

[MIT](LICENSE) for the code. See [NOTICE.md](NOTICE.md) for the books and fonts.
