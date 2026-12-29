// Runs before the page is drawn, so the colours never flash. src/ui.ts keeps the copy of the theme up to date.
document.documentElement.dataset.theme =
  localStorage.getItem("theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "day");

// Android draws its clock and buttons over the page. Its WebView gives their height only to the first page,
// so MainActivity (scripts/android-init.sh) gives it to all of them.
function fitBars() {
  const { SystemBars: bars } = window;
  if (!bars?.top) return;
  for (const side of ["top", "bottom"]) {
    const height = bars[side]();
    if (height) document.documentElement.style.setProperty(`--safe-${side}`, `${height}px`);
  }
}
fitBars();
addEventListener("resize", fitBars);
