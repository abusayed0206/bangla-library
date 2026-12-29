// Runs before the page is drawn, so the colours never flash. src/ui.ts keeps the copy of the theme up to date.
document.documentElement.dataset.theme =
  localStorage.getItem("theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "day");
