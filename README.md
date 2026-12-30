<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="" width="128">
</p>

<h1 align="center">Bangla Library (বাংলা লাইব্রেরি)</h1>

<p align="center">
  More than 650 classic Bangla books to read for free, online and offline.<br>
  No ads, no account, no tracking.
</p>

<p align="center">
  <a href="https://bangla-library.sayed.app"><b>Read in your browser</b></a> ·
  <a href="https://github.com/abusayed0206/bangla-library/releases/latest"><b>Download the app</b></a>
</p>

<p align="center">
  <a href="https://github.com/abusayed0206/bangla-library/actions/workflows/ci.yml"><img src="https://github.com/abusayed0206/bangla-library/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="https://github.com/abusayed0206/bangla-library/releases/latest"><img src="https://img.shields.io/github/v/release/abusayed0206/bangla-library?color=006a4e" alt="Latest version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-f42a41" alt="Code licence: MIT"></a>
</p>

<p align="center">
  <img src="docs/images/library.webp" alt="The library on a computer: book covers and search" width="800">
</p>

Read Rabindranath Tagore, Bankim Chandra Chattopadhyay, Sarat Chandra Chattopadhyay and more than 270 other authors: novels, stories, poems, plays, travel and crime. Volunteers of [Bengali Wikisource](https://bn.wikisource.org) typed and proofread every book, and new ones arrive every month.

**বাংলায়:** ৬৫০টির বেশি পুরোনো বাংলা বই পড়ুন বিনামূল্যে, ইন্টারনেট থাকুক বা না থাকুক। বিজ্ঞাপন, অ্যাকাউন্ট বা ট্র্যাকিং নেই। [এখনই ব্রাউজারে পড়ুন](https://bangla-library.sayed.app)।

## Get the app

| Device | How to get it |
|---|---|
| Any device | [Read in the browser](https://bangla-library.sayed.app), nothing to install |
| Windows 10 and 11 | [Installer (`.exe`)](https://github.com/abusayed0206/bangla-library/releases/latest), or the [Microsoft Store](https://apps.microsoft.com/detail/9NJ4LPWFW5RR) |
| Android 7 and later | [`.apk` file](https://github.com/abusayed0206/bangla-library/releases/latest) |
| Linux | [`.AppImage`, `.deb` or `.rpm`](https://github.com/abusayed0206/bangla-library/releases/latest) |
| macOS 13.3 and later | [`.dmg`, for Apple Silicon (`aarch64`) or Intel (`x64`)](https://github.com/abusayed0206/bangla-library/releases/latest) |

On Windows you can also install the Store version with winget:

```powershell
winget install 9NJ4LPWFW5RR --source msstore
```

The app is not on Google Play for everyone yet: it is in a closed test there.

- **Windows** may say that it does not know the installer. Choose **More info**, then **Run anyway**.
- **Mac:** try to open the app once. Then go to **System Settings > Privacy & Security** and choose **Open Anyway**.
- **Android** asks you to allow installing apps from your browser.

## What you can do

- **Read your way.** Scroll, or turn one or two pages at a time. Choose from nine Bangla fonts, any text size, and day, paper or night colours.
- **Pick up where you stopped.** The app remembers your place in every book, and you can name your bookmarks.
- **Find a book.** Search in Bangla or English ("tagore" works), or browse by type, decade and author.
- **Look before you start.** See the opening lines, the chapters and how long the book takes to read.
- **Read without internet.** Download one book or the whole library, or save a book as an EPUB file for another reader.

<p align="center">
  <img src="docs/images/two-pages.webp" alt="A book open at two pages" width="800">
</p>
<p align="center">
  <img src="docs/images/phone-library.webp" alt="The library on a phone" width="240">
  <img src="docs/images/phone-book.webp" alt="A book on a phone, before you start reading" width="240">
  <img src="docs/images/phone-paper.webp" alt="Reading on a phone in paper colours" width="240">
</p>

## Questions

**Is it legal and really free?** Yes. The books are in the public domain or under a free licence, and each book's page says which. The app costs nothing and shows no ads.

**What does the app know about me?** Nothing leaves your device: not what you read, not your bookmarks. See the [privacy policy](PRIVACY.md).

**I found a typing mistake in a book.** The text comes from Bengali Wikisource, where anyone can correct it. The app gets the corrected book with a later monthly update.

**Something does not work, or I have an idea.** [Open an issue](https://github.com/abusayed0206/bangla-library/issues) or write to [hello@sayed.app](mailto:hello@sayed.app), in Bangla or English.

## For developers

The app is open source. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to run and change it. The books and their data come from [abusayed0206/wikisource](https://github.com/abusayed0206/wikisource), which has a free API that you can use too.

## Credits and licence

Made by Sayed, [sayed.app](https://sayed.app). Thank you to the volunteers of Bengali Wikisource. This app is independent and not affiliated with the Wikimedia Foundation.

The code is under the [MIT licence](LICENSE). [NOTICE.md](NOTICE.md) covers the books and fonts.
