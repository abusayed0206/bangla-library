import re

with open(r"d:\Github\bangla-library\src\main.ts", "r", encoding="utf-8") as f:
    content = f.read()

# 1. Clean up the themes.register block
register_block = """    currentRendition.themes.register("dark", {
        "body": { "background": "#121212 !important", "color": "#f0f0f0 !important" }
    });
    currentRendition.themes.register("light", {
        "body": { "background": "#fdfdfd !important", "color": "#111111 !important" }
    });
    currentRendition.themes.register("sepia", {
        "body": { "background": "#f4ecd8 !important", "color": "#5b4636 !important" }
    });

    currentRendition.themes.select(theme);"""

content = content.replace(register_block, "")

# 2. Update the dynamic-theme injection in the content hook
old_theme_block = """        const themeStyle = contents.document.createElement("style");
        themeStyle.id = "dynamic-theme";
        invoke("get_setting", { key: "theme" }).then(theme => {
            const t = theme || "light";
            let bg = "#fdfdfd"; let fg = "#111111";
            if (t === "dark") { bg = "#121212"; fg = "#f0f0f0"; }
            else if (t === "sepia") { bg = "#f4ecd8"; fg = "#5b4636"; }
            themeStyle.innerHTML = `body { background: ${bg} !important; color: ${fg} !important; }`;
            contents.document.head.appendChild(themeStyle);
        });"""
content = content.replace(old_theme_block, "")

# 3. Update the global style block injected into iframe
old_style_block = """            html, body { background: transparent !important; }
            body * { color: inherit !important; background-color: transparent !important; background-image: none !important; }
            a { color: var(--accent-secondary) !important; }
            img, svg { max-width: 100% !important; max-height: 100vh !important; height: auto !important; }"""

new_style_block = """            html, body { background: transparent !important; color: var(--text-color) !important; }
            body * { color: inherit !important; background-color: transparent !important; background-image: none !important; }
            a { color: var(--accent-color) !important; }
            img, svg { max-width: 100% !important; max-height: 100vh !important; height: auto !important; }"""

content = content.replace(old_style_block, new_style_block)

# 4. Add the sync function in the content hook so it grabs variables on load
hook_start = "currentRendition.hooks.content.register(function(contents: any) {"
hook_sync = """    currentRendition.hooks.content.register(function(contents: any) {
        const doc = contents.document;
        doc.documentElement.style.setProperty('--bg-color', document.documentElement.style.getPropertyValue('--bg-color'));
        doc.documentElement.style.setProperty('--text-color', document.documentElement.style.getPropertyValue('--text-color'));
        doc.documentElement.style.setProperty('--accent-color', document.documentElement.style.getPropertyValue('--accent-color'));
"""
content = content.replace(hook_start, hook_sync)

# 5. Fix the theme toggle event
old_toggle = """        currentRendition?.themes.select(newTheme);
        invoke("set_setting", { key: "theme", value: newTheme }); // Background update
        applyUITheme(newTheme as any);

        const iframes = document.getElementById("viewer")?.querySelectorAll("iframe");
        iframes?.forEach(iframe => {
            const doc = iframe.contentDocument;
            if (doc) {
                let dynTheme = doc.getElementById('dynamic-theme');
                if (dynTheme) {
                    let bg = "#fdfdfd"; let fg = "#111111";
                    if (newTheme === "dark") { bg = "#121212"; fg = "#f0f0f0"; }
                    else if (newTheme === "sepia") { bg = "#f4ecd8"; fg = "#5b4636"; }
                    dynTheme.innerHTML = `body { background: ${bg} !important; color: ${fg} !important; }`;
                }
            }
        });"""

new_toggle = """        invoke("set_setting", { key: "theme", value: newTheme }); // Background update
        applyUITheme(newTheme as any);

        // Sync CSS variables to all iframes
        const iframes = document.getElementById("viewer")?.querySelectorAll("iframe");
        iframes?.forEach(iframe => {
            const doc = iframe.contentDocument;
            if (doc) {
                doc.documentElement.style.setProperty('--bg-color', document.documentElement.style.getPropertyValue('--bg-color'));
                doc.documentElement.style.setProperty('--text-color', document.documentElement.style.getPropertyValue('--text-color'));
                doc.documentElement.style.setProperty('--accent-color', document.documentElement.style.getPropertyValue('--accent-color'));
            }
        });"""

content = content.replace(old_toggle, new_toggle)

with open(r"d:\Github\bangla-library\src\main.ts", "w", encoding="utf-8") as f:
    f.write(content)

print("Done")
