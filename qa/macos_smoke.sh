#!/bin/bash
# Installs the app from the .dmg and opens it twice. WKWebView has no WebDriver, so the database
# and the screenshots are the evidence; look at the screenshots as well.
# Usage: bash qa/macos_smoke.sh <file.dmg> <arm64|x86_64>
set -euo pipefail

app="/Applications/Bangla Library.app"
data="$HOME/Library/Application Support/app.sayed.banglalibrary"

mount=$(mktemp -d)
hdiutil attach -quiet -nobrowse -mountpoint "$mount" "$1"
cp -R "$mount/Bangla Library.app" /Applications/
hdiutil detach -quiet "$mount"
codesign --verify --deep --strict "$app"
lipo "$app/Contents/MacOS/"* -verify_arch "$2"

shot() {
  pgrep -f "$app" > /dev/null || { echo "The app is not running"; exit 1; }
  screencapture -x "macos-$2-$1.png"
}

open "$app"
for _ in $(seq 60); do [ -e "$data/bangla-library.sqlite3" ] && break; sleep 1; done
[ "$(sqlite3 "$data/bangla-library.sqlite3" 'PRAGMA user_version')" = 2 ]
sleep 10
shot 1-library "$2"

osascript -e 'tell application "Bangla Library" to quit'
sleep 3
# A place in a book that is on the device: the reader must open it by itself, which shows whether WebKit can run it
curl -sSfL -o "$data/cache/epubs/868164.epub" https://bdlit.sayed.app/books/868164.epub
sqlite3 "$data/bangla-library.sqlite3" "INSERT INTO place (book_id, progress, cfi, updated_at) VALUES ('868164', 0.42, 'epubcfi(/6/36[c14_80_dine_bhupradaksina_prathama_khanda_caturddasa_pariccheda]!/4/2)', 1);"
open "$app"
sleep 10
shot 2-continue "$2"
# Only for the screenshot: a Mac may refuse key presses and clicks from a script
osascript -e 'tell application "System Events" to tell process "Bangla Library" to click (first link of UI element 1 of scroll area 1 of group 1 of group 1 of window 1 whose name contains "ভূপ্রদক্ষিণ")' || true
sleep 6
shot 3-reader "$2"
echo "macOS app works"
