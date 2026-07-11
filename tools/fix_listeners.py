import re

with open(r"d:\Github\bangla-library\src\main.ts", "r", encoding="utf-8") as f:
    content = f.read()

helpers = """function clearEventListeners(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    const clone = el.cloneNode(true);
    el.parentNode?.replaceChild(clone, el);
}

function clearClassEventListeners(className: string) {
    document.querySelectorAll("." + className).forEach(el => {
        const clone = el.cloneNode(true);
        el.parentNode?.replaceChild(clone, el);
    });
}

function setupReaderControls() {"""

content = content.replace("function setupReaderControls() {", helpers)

old_manual_clone = """    // Remove old listeners to avoid duplicates
    const newPrev = prevBtn?.cloneNode(true);
    const newNext = nextBtn?.cloneNode(true);
    const newBack = backBtn?.cloneNode(true);
    if(prevBtn && newPrev) prevBtn.parentNode?.replaceChild(newPrev, prevBtn);
    if(nextBtn && newNext) nextBtn.parentNode?.replaceChild(newNext, nextBtn);
    if(backBtn && newBack) backBtn.parentNode?.replaceChild(newBack, backBtn);"""

new_manual_clone = """    clearEventListeners("reader-prev");
    clearEventListeners("reader-next");
    clearEventListeners("reader-back");"""

content = content.replace(old_manual_clone, new_manual_clone)

injections = [
    ("font-decrease", 'document.getElementById("font-decrease")?.addEventListener'),
    ("font-increase", 'document.getElementById("font-increase")?.addEventListener'),
    ("spread-toggle", 'document.getElementById("spread-toggle")?.addEventListener'),
    ("theme-toggle", 'document.getElementById("theme-toggle")?.addEventListener'),
    ("fullscreen-btn", 'document.getElementById("fullscreen-btn")?.addEventListener'),
    ("btn-bookmark", 'document.getElementById("btn-bookmark")?.addEventListener'),
    ("btn-bookmarks-list", 'document.getElementById("btn-bookmarks-list")?.addEventListener'),
    ("close-bookmarks", 'document.getElementById("close-bookmarks")?.addEventListener'),
    ("btn-share", 'document.getElementById("btn-share")?.addEventListener'),
    ("close-export", 'document.getElementById("close-export")?.addEventListener'),
    ("btn-copy-attribution", 'document.getElementById("btn-copy-attribution")?.addEventListener')
]

for id, target in injections:
    if target in content:
        content = content.replace(target, f'clearEventListeners("{id}");\n    {target}')

# font-switcher and view-mode are attached via a variable
if 'fontSwitcher.addEventListener' in content:
    content = content.replace('fontSwitcher.addEventListener', 'clearEventListeners("font-switcher");\n        document.getElementById("font-switcher")?.addEventListener')
if 'viewModeSelect.addEventListener' in content:
    content = content.replace('viewModeSelect.addEventListener', 'clearEventListeners("view-mode");\n        document.getElementById("view-mode")?.addEventListener')

# btn-export
content = content.replace('document.querySelectorAll(".btn-export").forEach(btn => {', 'clearClassEventListeners("btn-export");\n    document.querySelectorAll(".btn-export").forEach(btn => {')

with open(r"d:\Github\bangla-library\src\main.ts", "w", encoding="utf-8") as f:
    f.write(content)

print("Done")
