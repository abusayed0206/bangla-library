export const THEMES = {
  light: {
    '--bg-color': '#fdfbf7', // cream
    '--text-color': '#111827', // ink
    '--accent-color': '#006a4e', // bd-green
  },
  dark: {
    '--bg-color': '#0f172a',
    '--text-color': '#f1f5f9',
    '--accent-color': '#34d399',
  },
  sepia: {
    '--bg-color': '#f4ecd8',
    '--text-color': '#5b4636',
    '--accent-color': '#006a4e',
  },
};

export const FONTS = {
  'sans-serif': 'Noto Sans Bengali, sans-serif',
  'serif': 'Noto Serif Bengali, serif',
};

// Applies theme to the document root (UI)
export function applyUITheme(themeId: keyof typeof THEMES) {
  const theme = THEMES[themeId] || THEMES.light;
  for (const [key, value] of Object.entries(theme)) {
    document.documentElement.style.setProperty(key, value);
  }
}

// Registers and applies theme to epub.js rendition
export function applyReaderTheme(rendition: any, themeId: keyof typeof THEMES) {
  if (!rendition) return;
  
  // Register all themes if not already done
  for (const [id, theme] of Object.entries(THEMES)) {
    rendition.themes.register(id, {
      body: {
        background: theme['--bg-color'],
        color: theme['--text-color'],
      },
      a: {
        color: theme['--accent-color'] + ' !important',
      }
    });
  }
  
  rendition.themes.select(themeId);
}

// Applies font to epub.js rendition
export function applyReaderFont(rendition: any, fontId: keyof typeof FONTS) {
  if (!rendition) return;
  const fontFamily = FONTS[fontId] || FONTS['sans-serif'];
  
  rendition.themes.register('custom-font', {
    body: {
      'font-family': `${fontFamily} !important`
    }
  });
  rendition.themes.select('custom-font');
}

export function applyReaderFontSize(rendition: any, percent: number) {
  if (!rendition) return;
  rendition.themes.fontSize(`${percent}%`);
}
