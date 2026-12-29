# Releasing

For the maintainer.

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

4. Upload the `.msixbundle` in Partner Center and the `.aab` in Play Console. See [the store checklists](listings/README.md).
5. Update **Get the app** in the README. After 0.2.0 it should link to the downloads for Android, Linux and macOS, with a note on opening the Mac app: it is not notarized by Apple, so people try to open it once and then choose **Open Anyway** in **System Settings > Privacy & Security**.

## Updater

`TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` sign every package that the app may install by itself. The public half is in `src-tauri/tauri.conf.json`. Without the private key no installed app can ever update itself again, so keep a backup.

## Android signing

A tagged release needs five repository secrets, `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `PLAY_UPLOAD_KEYSTORE_BASE64` and `PLAY_UPLOAD_PASSWORD`, and the variable `ANDROID_CERT_SHA256`, the public fingerprint of the signing key. A run by hand works without them and makes an APK that is only for trying.

In Play App Signing, provide your own app signing key **before the first open test or production release**. Otherwise people cannot switch between the Play version and the APK.
