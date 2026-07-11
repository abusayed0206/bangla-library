export const THEMES = {
  light: {},
  dark: {},
  sepia: {},
};

export const FONTS = {
  'sans-serif': 'Noto Sans Bengali, sans-serif',
  'serif': 'Noto Serif Bengali, serif',
};

// Applies theme to the document root (UI)
export function applyUITheme(themeId: string) {
  document.body.setAttribute("data-theme", themeId);
}
