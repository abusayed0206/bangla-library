import { defineConfig } from "vite";

const pages = ["index", "book", "read", "marks", "settings"];

export default defineConfig({
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  build: {
    // WebKit of macOS 13.3 and WebKitGTK, and the WebView of current Android phones
    target: ["chrome111", "safari16.4"],
    rollupOptions: { input: Object.fromEntries(pages.map((page) => [page, `${page}.html`])) },
  },
});
