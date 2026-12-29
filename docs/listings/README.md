# Store checklists

The texts for Android are in `fastlane/metadata/android`. `node scripts/check-listings.mjs` checks their length. Pictures: the **Release** workflow makes them, see the files `screenshots-linux-x64` and `screenshots-android` of a run.

## Microsoft Store

Update the existing product, Store ID `9NJ4LPWFW5RR`. Do not make a new one.

1. Partner Center > বাংলা লাইব্রেরি > Update. Upload the `.msixbundle` from the release. Its ID must be `abusayed.dev.BanglaLibrary`, which the workflow checks.
2. Product name, `বাংলা লাইব্রেরি`, must still be reserved.
3. At least four screenshots, 1366 x 768 or larger.
4. Privacy policy: `https://github.com/abusayed0206/bangla-library/blob/main/PRIVACY.md`
5. Text: use `full_description.txt`.

## Google Play

1. Create the app: name from `title.txt`, app, free, category **Books & Reference**.
2. Setup > App signing: give your own signing key first. This cannot be changed after the first open test or production release.
3. Upload the `.aab` to **internal testing** first. Every upload uses up its version code, so never upload a trial build.
4. Forms: no ads, no login, target group 13 and older, not a news app. Data safety: no data collected, no data shared. The app contacts `bdlit.sayed.app` only to get books.
5. Privacy policy: the same address as above.
6. A new personal account needs 12 testers for 14 days before production.
