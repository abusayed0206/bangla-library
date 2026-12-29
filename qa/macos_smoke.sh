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
# A place and a book in the folder of the app: the library must offer to continue.
curl -sSfL -o "$data/cache/epubs/868164.epub" https://bdlit.sayed.app/books/868164.epub
sqlite3 "$data/bangla-library.sqlite3" "INSERT INTO place (book_id, progress, cfi, updated_at) VALUES ('868164', 0.42, 'epubcfi(/6/36[c14_80_dine_bhupradaksina_prathama_khanda_caturddasa_pariccheda]!/4/2)', 1);"
open "$app"
sleep 10
shot 2-continue "$2"
# A click on the book under "continue reading", to see the reader itself. Look at the picture.
osascript -l JavaScript -e '
  ObjC.import("Cocoa");
  const app = Application("System Events").processes["Bangla Library"];
  app.frontmost = true;
  const [x, y] = app.windows[0].position();
  const point = $.CGPointMake(x + 200, y + 330);
  for (const kind of [$.kCGEventMouseMoved, $.kCGEventLeftMouseDown, $.kCGEventLeftMouseUp]) {
    $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateMouseEvent($(), kind, point, $.kCGMouseButtonLeft));
    delay(0.2);
  }' || echo "::warning::This Mac does not allow clicks: there is no picture of the reader"
sleep 8
shot 3-reader "$2"
echo "macOS app works"
