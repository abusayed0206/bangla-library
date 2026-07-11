import re

with open(r"d:\Github\bangla-library\src\main.ts", "r", encoding="utf-8") as f:
    content = f.read()

old_sync = """        const doc = contents.document;
        doc.documentElement.style.setProperty('--bg-color', document.documentElement.style.getPropertyValue('--bg-color'));
        doc.documentElement.style.setProperty('--text-color', document.documentElement.style.getPropertyValue('--text-color'));
        doc.documentElement.style.setProperty('--accent-color', document.documentElement.style.getPropertyValue('--accent-color'));"""

new_sync = """        const doc = contents.document;
        const compStyle = getComputedStyle(document.body);
        doc.documentElement.style.setProperty('--bg-color', compStyle.getPropertyValue('--bg-color').trim());
        doc.documentElement.style.setProperty('--text-color', compStyle.getPropertyValue('--text-primary').trim());
        doc.documentElement.style.setProperty('--accent-color', compStyle.getPropertyValue('--accent-color').trim());"""

content = content.replace(old_sync, new_sync)

old_toggle_sync = """        const iframes = document.getElementById("viewer")?.querySelectorAll("iframe");
        iframes?.forEach(iframe => {
            const doc = iframe.contentDocument;
            if (doc) {
                doc.documentElement.style.setProperty('--bg-color', document.documentElement.style.getPropertyValue('--bg-color'));
                doc.documentElement.style.setProperty('--text-color', document.documentElement.style.getPropertyValue('--text-color'));
                doc.documentElement.style.setProperty('--accent-color', document.documentElement.style.getPropertyValue('--accent-color'));
            }
        });"""

new_toggle_sync = """        const iframes = document.getElementById("viewer")?.querySelectorAll("iframe");
        iframes?.forEach(iframe => {
            const doc = iframe.contentDocument;
            if (doc) {
                const compStyle = getComputedStyle(document.body);
                doc.documentElement.style.setProperty('--bg-color', compStyle.getPropertyValue('--bg-color').trim());
                doc.documentElement.style.setProperty('--text-color', compStyle.getPropertyValue('--text-primary').trim());
                doc.documentElement.style.setProperty('--accent-color', compStyle.getPropertyValue('--accent-color').trim());
            }
        });"""

content = content.replace(old_toggle_sync, new_toggle_sync)

old_progress = """    }).then(() => {
        console.log("Locations generated");
    }).catch((e: any) => {"""

new_progress = """    }).then(() => {
        console.log("Locations generated");
        if (currentRendition && currentRendition.location && currentRendition.location.start) {
            const percentage = currentBookObj.locations.percentageFromCfi(currentRendition.location.start.cfi);
            const pctDisplay = Math.round(percentage * 100);
            const pBar = document.getElementById("reader-progress-bar");
            if (pBar) pBar.style.width = `${pctDisplay}%`;
            const locEl = document.getElementById("reader-location");
            if (locEl) locEl.textContent = `${enToBn(pctDisplay)}% পড়া হয়েছে`;
        }
    }).catch((e: any) => {"""

content = content.replace(old_progress, new_progress)

with open(r"d:\Github\bangla-library\src\main.ts", "w", encoding="utf-8") as f:
    f.write(content)

with open(r"d:\Github\bangla-library\src\theme.ts", "w", encoding="utf-8") as f:
    f.write('''export const THEMES = {
  light: {},
  dark: {},
  sepia: {},
};

export const FONTS = {
  \\'sans-serif\\': \\'Noto Sans Bengali, sans-serif\\',
  \\'serif\\': \\'Noto Serif Bengali, serif\\',
};

// Applies theme to the document root (UI)
export function applyUITheme(themeId: string) {
  document.body.setAttribute("data-theme", themeId);
}
''')

print("Done")
