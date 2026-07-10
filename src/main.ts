import { invoke } from "@tauri-apps/api/core";
// import ePub from "epubjs"; // Will be used when reader is fully implemented

let isOnline = false;

async function checkInternet() {
  const badge = document.getElementById("connectivity-badge");
  if (!badge) return;
  
  try {
    isOnline = await invoke("check_internet");
    badge.textContent = isOnline ? "Online" : "Offline";
    badge.className = `badge ${isOnline ? "online" : "offline"}`;
  } catch (e) {
    isOnline = false;
    badge.textContent = "Offline";
    badge.className = "badge offline";
  }
}

async function syncCatalog() {
  const setupProgress = document.getElementById("setup-progress");
  const setupError = document.getElementById("setup-error");
  
  if (setupProgress) setupProgress.classList.remove("hidden");
  if (setupError) setupError.classList.add("hidden");

  try {
    const summary = await invoke("sync_catalog");
    console.log("Sync summary:", summary);
    showLibrary();
  } catch (e) {
    console.error("Sync failed:", e);
    if (setupProgress) setupProgress.classList.add("hidden");
    if (setupError) setupError.classList.remove("hidden");
  }
}

interface BookListItem {
  id: string;
  title: string;
  author: string;
  proofread_status: string;
  is_cached: boolean;
  reading_percent: number | null;
}

function showLibrary() {
  document.getElementById("setup-screen")?.classList.add("hidden");
  document.getElementById("library-screen")?.classList.remove("hidden");
  
  loadAllBooks();
}

let currentView = 'all';

async function loadAllBooks() {
  currentView = 'all';
  try {
    const books: BookListItem[] = await invoke("get_books");
    renderBookList(books);
  } catch (e) {
    console.error("Failed to load books", e);
  }
}

interface AuthorItem {
  id: string;
  name: string;
  book_count: number;
}

interface CategoryItem {
  name: string;
  book_count: number;
}

async function loadAuthors() {
  currentView = 'authors';
  try {
    const authors: AuthorItem[] = await invoke("get_authors");
    const bookList = document.getElementById("book-list");
    if (!bookList) return;
    
    bookList.innerHTML = "";
    for (const author of authors) {
      const el = document.createElement("div");
      el.className = "book-item";
      el.innerHTML = `
        <div class="book-info">
          <h3>${author.name}</h3>
          <p>${author.book_count} books</p>
        </div>
      `;
      el.addEventListener("click", () => loadBooksByAuthor(author.id));
      bookList.appendChild(el);
    }
  } catch (e) {
    console.error("Failed to load authors", e);
  }
}

async function loadCategories() {
  currentView = 'categories';
  try {
    const categories: CategoryItem[] = await invoke("get_categories");
    const bookList = document.getElementById("book-list");
    if (!bookList) return;
    
    bookList.innerHTML = "";
    for (const category of categories) {
      const el = document.createElement("div");
      el.className = "book-item";
      el.innerHTML = `
        <div class="book-info">
          <h3>${category.name}</h3>
          <p>${category.book_count} books</p>
        </div>
      `;
      el.addEventListener("click", () => loadBooksByCategory(category.name));
      bookList.appendChild(el);
    }
  } catch (e) {
    console.error("Failed to load categories", e);
  }
}

async function loadBooksByAuthor(authorId: string) {
  try {
    const books: BookListItem[] = await invoke("get_books_by_author", { authorId });
    renderBookList(books);
  } catch (e) {
    console.error("Failed to load books by author", e);
  }
}

async function loadBooksByCategory(categoryName: string) {
  try {
    const books: BookListItem[] = await invoke("get_books_by_category", { categoryName });
    renderBookList(books);
  } catch (e) {
    console.error("Failed to load books by category", e);
  }
}

let searchTimeout: any = null;
async function onSearchInput(e: any) {
  const query = e.target.value;
  if (searchTimeout) clearTimeout(searchTimeout);
  
  if (!query || query.trim() === '') {
    if (currentView === 'all') loadAllBooks();
    else if (currentView === 'authors') loadAuthors();
    else if (currentView === 'categories') loadCategories();
    return;
  }

  searchTimeout = setTimeout(async () => {
    try {
      const books: BookListItem[] = await invoke("search_books", { query });
      renderBookList(books);
    } catch (err) {
      console.error("Search failed", err);
    }
  }, 300);
}

function renderBookList(books: BookListItem[]) {
  const bookList = document.getElementById("book-list");
  if (!bookList) return;
  
  bookList.innerHTML = "";
  for (const book of books) {
    const el = document.createElement("div");
    el.className = "book-item";
    el.innerHTML = `
      <div class="book-info">
        <h3>${book.title}</h3>
        <p>${book.author}</p>
      </div>
      <div class="book-meta">
        <span class="status ${book.proofread_status}">${book.proofread_status}</span>
        ${book.is_cached ? '<span class="icon-cached">💾</span>' : ''}
        ${book.reading_percent ? `<div class="progress"><div class="progress-bar" style="width: ${book.reading_percent}%"></div></div>` : ''}
      </div>
    `;
    el.addEventListener("click", () => openReader(book.id));
    bookList.appendChild(el);
  }
}

// Settings state
async function initSettings() {
  const theme = await invoke("get_setting", { key: "theme" }) as string || "light";
  const font = await invoke("get_setting", { key: "reader_font" }) as string || "sans-serif";
  const fontSize = await invoke("get_setting", { key: "reader_font_size" }) as string || "100";
  
  applyUITheme(theme as "light" | "dark" | "sepia");
  
  const themeSelect = document.getElementById("global-theme") as HTMLSelectElement;
  if (themeSelect) themeSelect.value = theme;
  
  const fontSelect = document.getElementById("global-font") as HTMLSelectElement;
  if (fontSelect) fontSelect.value = font;
  
  const fontSizeSlider = document.getElementById("global-font-size") as HTMLInputElement;
  if (fontSizeSlider) fontSizeSlider.value = fontSize;
  const fontSizeVal = document.getElementById("global-font-size-val");
  if (fontSizeVal) fontSizeVal.textContent = fontSize + "%";

  updateCacheSize();
}

async function updateCacheSize() {
  const sizeVal = document.getElementById("cache-size-val");
  if (sizeVal) {
    try {
      const bytes: number = await invoke("get_cache_size");
      const mb = (bytes / (1024 * 1024)).toFixed(2);
      sizeVal.textContent = `${mb} MB`;
    } catch (e) {
      sizeVal.textContent = "Error";
    }
  }
}

function showSettings() {
  document.getElementById("library-screen")?.classList.add("hidden");
  document.getElementById("settings-screen")?.classList.remove("hidden");
}

function hideSettings() {
  document.getElementById("settings-screen")?.classList.add("hidden");
  document.getElementById("library-screen")?.classList.remove("hidden");
}

async function handleSettingChange(e: Event) {
  const target = e.target as HTMLInputElement | HTMLSelectElement;
  if (target.id === "global-theme") {
    const val = target.value;
    await invoke("set_setting", { key: "theme", value: val });
    applyUITheme(val as "light" | "dark" | "sepia");
  } else if (target.id === "global-font") {
    await invoke("set_setting", { key: "reader_font", value: target.value });
  } else if (target.id === "global-font-size") {
    await invoke("set_setting", { key: "reader_font_size", value: target.value });
    const valEl = document.getElementById("global-font-size-val");
    if (valEl) valEl.textContent = target.value + "%";
  }
}

// Wire up events
document.addEventListener("DOMContentLoaded", () => {
  initSettings();
  
  document.getElementById("nav-all")?.addEventListener("click", loadAllBooks);
  document.getElementById("nav-authors")?.addEventListener("click", loadAuthors);
  document.getElementById("nav-categories")?.addEventListener("click", loadCategories);
  document.getElementById("nav-settings")?.addEventListener("click", showSettings);
  document.getElementById("settings-back")?.addEventListener("click", hideSettings);
  document.getElementById("search-input")?.addEventListener("input", onSearchInput);
  
  document.getElementById("global-theme")?.addEventListener("change", handleSettingChange);
  document.getElementById("global-font")?.addEventListener("change", handleSettingChange);
  document.getElementById("global-font-size")?.addEventListener("input", handleSettingChange);

  document.getElementById("btn-clear-cache")?.addEventListener("click", async () => {
    if (confirm("Are you sure you want to clear all downloaded books? Your reading progress and bookmarks will be kept.")) {
        try {
            await invoke("clear_cache");
            updateCacheSize();
            alert("Cache cleared successfully!");
            loadAllBooks();
        } catch (e) {
            alert("Failed to clear cache: " + e);
        }
    }
  });

  document.getElementById("btn-check-updates")?.addEventListener("click", async () => {
    const statusEl = document.getElementById("update-status");
    if (statusEl) statusEl.textContent = "Checking for updates...";
    try {
        const isOnline = await invoke("check_internet");
        if (!isOnline) {
            if (statusEl) statusEl.textContent = "Offline. Connect to the internet.";
            return;
        }
        const summary: any = await invoke("sync_catalog");
        if (summary.books_added_or_updated === 0) {
            if (statusEl) statusEl.textContent = "Catalog is up to date.";
        } else {
            if (statusEl) statusEl.textContent = `Updated! ${summary.books_added_or_updated} changes.`;
            loadAllBooks();
        }
    } catch (e) {
        if (statusEl) statusEl.textContent = "Update failed: " + e;
    }
  });

  document.getElementById("btn-download-all")?.addEventListener("click", async (e: any) => {
    const btn = e.target as HTMLButtonElement;
    btn.disabled = true;
    
    const progContainer = document.getElementById("download-all-progress-container");
    const progBar = document.getElementById("download-all-progress") as HTMLProgressElement;
    const progText = document.getElementById("download-all-text");
    
    if (progContainer) progContainer.classList.remove("hidden");
    if (progText) progText.textContent = "Calculating remaining books...";

    try {
        const missingIds: string[] = await invoke("get_missing_books");
        if (missingIds.length === 0) {
            if (progText) progText.textContent = "All books are already downloaded!";
            btn.disabled = false;
            return;
        }

        if (progBar) progBar.max = missingIds.length;
        
        let downloaded = 0;
        
        // Concurrency limit of 3
        const CONCURRENCY = 3;
        let idx = 0;
        
        const downloadNext = async (): Promise<void> => {
            if (idx >= missingIds.length) return;
            const currentId = missingIds[idx++];
            try {
                await invoke("download_book", { bookId: currentId, format: "epub-3" });
            } catch (err) {
                console.error("Failed to download book", currentId, err);
            }
            downloaded++;
            if (progBar) progBar.value = downloaded;
            if (progText) progText.textContent = `${downloaded} / ${missingIds.length} downloaded`;
            
            // update cache size every 10 books or when done
            if (downloaded % 10 === 0 || downloaded === missingIds.length) {
                updateCacheSize();
            }
            
            return downloadNext();
        };

        const workers = [];
        for (let i = 0; i < CONCURRENCY; i++) {
            workers.push(downloadNext());
        }

        await Promise.all(workers);
        if (progText) progText.textContent = "Download complete!";
    } catch (err) {
        if (progText) progText.textContent = "Error fetching missing books: " + err;
    }
    
    btn.disabled = false;
  });
});

import { listen } from "@tauri-apps/api/event";
import ePub from "epubjs";
import { applyUITheme, applyReaderTheme, applyReaderFont, applyReaderFontSize } from "./theme";
import { save } from "@tauri-apps/plugin-dialog";
import { convertFileSrc } from '@tauri-apps/api/core';

let currentBookObj: any = null;
let currentRendition: any = null;
let currentBookId: string | null = null;
let progressThrottle: any = null;

// Initialize Theme
applyUITheme('light');

async function downloadAndCacheBook(bookId: string): Promise<boolean> {
  const loadingEl = document.getElementById("reader-loading");
  const progressContainer = document.getElementById("reader-progress-container");
  const progressBar = document.getElementById("reader-progress-bar") as HTMLProgressElement;
  const progressPercent = document.getElementById("reader-progress-percent");
  
  if (loadingEl) loadingEl.classList.remove("hidden");
  if (progressContainer) progressContainer.classList.remove("hidden");
  
  const unlisten = await listen("download-progress", (event: any) => {
    if (event.payload.book_id === bookId && event.payload.total_bytes > 0) {
      const p = Math.round((event.payload.bytes_downloaded / event.payload.total_bytes) * 100);
      if (progressBar) progressBar.value = p;
      if (progressPercent) progressPercent.textContent = `${p}%`;
    }
  });

  try {
    await invoke("download_book", { bookId, format: "epub-3" });
    unlisten();
    if (loadingEl) loadingEl.classList.add("hidden");
    return true;
  } catch (e) {
    console.error("Download failed:", e);
    unlisten();
    if (loadingEl) loadingEl.classList.add("hidden");
    alert("Failed to download book: " + e);
    return false;
  }
}

async function openReader(bookId: string) {
    document.getElementById("library-screen")?.classList.add("hidden");
    document.getElementById("reader-screen")?.classList.remove("hidden");
    
    const titleEl = document.getElementById("reader-title");
    if (titleEl) titleEl.textContent = "Loading...";

    // Ensure we have books list to check if cached and get title
    let books: BookListItem[] = [];
    try {
      books = await invoke("get_books");
    } catch(e) {}
    
    const book = books.find(b => b.id === bookId);
    if (book && titleEl) titleEl.textContent = book.title;

    if (book && !book.is_cached) {
      if (!isOnline) {
        alert("You are offline. Connect to the internet to download this book.");
        document.getElementById("reader-screen")?.classList.add("hidden");
        document.getElementById("library-screen")?.classList.remove("hidden");
        return;
      }
      const success = await downloadAndCacheBook(bookId);
      if (!success) {
        document.getElementById("reader-screen")?.classList.add("hidden");
        document.getElementById("library-screen")?.classList.remove("hidden");
        return;
      }
    }

    currentBookId = bookId;
    initEpubJs(bookId);
}

async function initEpubJs(bookId: string) {
    const viewer = document.getElementById("viewer");
    if (viewer) viewer.innerHTML = ""; // clear previous

    let epubPath = "";
    try {
        epubPath = await invoke("get_cached_epub_path", { bookId });
    } catch (e) {
        alert("Could not locate cached epub file: " + e);
        return;
    }

    // Convert the absolute file path to an asset:// URL that epub.js can fetch
    const url = convertFileSrc(epubPath);
    currentBookObj = ePub(url);

    currentRendition = currentBookObj.renderTo("viewer", {
        width: "100%",
        height: "100%",
        spread: "none",
        manager: "continuous",
        flow: "paginated",
    });

    // Theme setup from global settings
    const theme = await invoke("get_setting", { key: "theme" }) as string || "light";
    const font = await invoke("get_setting", { key: "reader_font" }) as string || "sans-serif";
    const fontSize = parseInt(await invoke("get_setting", { key: "reader_font_size" }) as string || "100");

    applyReaderTheme(currentRendition, theme as any);
    applyReaderFont(currentRendition, font as any);
    applyReaderFontSize(currentRendition, fontSize);

    // Handle pagination controls
    document.getElementById("reader-prev")?.addEventListener("click", () => currentRendition.prev());
    document.getElementById("reader-next")?.addEventListener("click", () => currentRendition.next());
    document.getElementById("reader-back")?.addEventListener("click", closeReader);
    
    // Bookmarks logic
    document.getElementById("btn-bookmark")?.addEventListener("click", async () => {
        if (!currentRendition || !currentBookId) return;
        const cfi = currentRendition.location.start.cfi;
        const label = prompt("Enter a label for this bookmark (optional):") || "";
        try {
            await invoke("add_bookmark", { bookId: currentBookId, cfi, label });
            alert("Bookmark saved!");
        } catch (e) {
            console.error("Failed to add bookmark", e);
        }
    });

    document.getElementById("btn-bookmarks-list")?.addEventListener("click", async () => {
        if (!currentBookId) return;
        const panel = document.getElementById("bookmarks-panel");
        const list = document.getElementById("bookmarks-list");
        if (panel && list) {
            list.innerHTML = "Loading...";
            panel.classList.remove("hidden");
            try {
                const bookmarks: any[] = await invoke("get_bookmarks", { bookId: currentBookId });
                list.innerHTML = "";
                if (bookmarks.length === 0) {
                    list.innerHTML = "<li>No bookmarks saved.</li>";
                }
                for (const b of bookmarks) {
                    const li = document.createElement("li");
                    const date = new Date(b.created_at).toLocaleDateString();
                    li.innerHTML = `<strong>${b.label || "Bookmark"}</strong> <small>${date}</small> <button class="btn-del-bookmark" data-id="${b.id}" style="float:right; padding: 2px 5px; font-size:12px; background:#F42A41;">X</button>`;
                    
                    li.querySelector("strong")?.addEventListener("click", () => {
                        currentRendition.display(b.cfi);
                        panel.classList.add("hidden");
                    });

                    li.querySelector(".btn-del-bookmark")?.addEventListener("click", async (e: any) => {
                        e.stopPropagation();
                        if (confirm("Delete this bookmark?")) {
                            await invoke("delete_bookmark", { id: b.id });
                            document.getElementById("btn-bookmarks-list")?.click(); // refresh list
                        }
                    });

                    list.appendChild(li);
                }
            } catch (e) {
                list.innerHTML = "<li>Failed to load bookmarks.</li>";
            }
        }
    });

    document.getElementById("close-bookmarks")?.addEventListener("click", () => {
        document.getElementById("bookmarks-panel")?.classList.add("hidden");
    });
    
    document.getElementById("btn-share")?.addEventListener("click", () => {
        document.getElementById("export-modal")?.classList.remove("hidden");
    });
    
    document.getElementById("close-export")?.addEventListener("click", () => {
        document.getElementById("export-modal")?.classList.add("hidden");
    });

    document.getElementById("btn-copy-attribution")?.addEventListener("click", () => {
        if (!currentBookId) return;
        const titleEl = document.getElementById("reader-title");
        const title = titleEl ? titleEl.textContent : "Book";
        const text = `"${title}" - Transcribed by Bengali Wikisource contributors.\nRead it for free on Bengali Wikisource or Bangla Library app.\nLicense: CC BY-SA 3.0`;
        navigator.clipboard.writeText(text).then(() => {
            alert("Attribution text copied to clipboard!");
        }).catch(err => {
            alert("Failed to copy text: " + err);
        });
    });



    document.querySelectorAll(".btn-export").forEach(btn => {
        btn.addEventListener("click", async (e: any) => {
            if (!currentBookId) return;
            const format = e.target.getAttribute("data-format");
            
            const titleEl = document.getElementById("reader-title");
            const title = titleEl ? titleEl.textContent : "Book";
            
            try {
                const savePath = await save({
                    defaultPath: `${title}.${format}`,
                    filters: [{ name: format.toUpperCase(), extensions: [format] }]
                });
                
                if (savePath) {
                    const loadingEl = document.getElementById("reader-loading");
                    const loadingText = document.getElementById("reader-loading-text");
                    if (loadingEl && loadingText) {
                        loadingText.textContent = "Exporting...";
                        loadingEl.classList.remove("hidden");
                    }
                    
                    await invoke("export_book", { bookId: currentBookId, format, savePath });
                    alert("Export successful!");
                    
                    if (loadingEl) loadingEl.classList.add("hidden");
                }
            } catch (err) {
                alert("Export failed: " + err);
                const loadingEl = document.getElementById("reader-loading");
                if (loadingEl) loadingEl.classList.add("hidden");
            }
        });
    });

    // Load progress
    let startLocation = undefined;
    try {
        const progress: any = await invoke("get_reading_progress", { bookId });
        if (progress && progress.cfi) {
            startLocation = progress.cfi;
        }
    } catch (e) {}

    currentRendition.display(startLocation);

    currentRendition.on("relocated", (location: any) => {
        const locEl = document.getElementById("reader-location");
        if (locEl) {
            // ePubJS location doesn't natively give percentage easily without generating locations
            // We'll just show the CFI or a generic indicator if generation isn't done
            locEl.textContent = `Page ${location.start.displayed.page || '-'}`;
        }

        // Throttle saving
        if (progressThrottle) clearTimeout(progressThrottle);
        progressThrottle = setTimeout(() => {
            invoke("save_reading_progress", {
                bookId: currentBookId,
                cfi: location.start.cfi,
                percent: null
            }).catch(console.error);
        }, 2000);
    });
}

function closeReader() {
    if (currentBookObj) {
        currentBookObj.destroy();
        currentBookObj = null;
        currentRendition = null;
        currentBookId = null;
    }
    document.getElementById("reader-screen")?.classList.add("hidden");
    document.getElementById("library-screen")?.classList.remove("hidden");
    loadAllBooks(); // refresh to show updated cache status and progress
}

window.addEventListener("DOMContentLoaded", async () => {
  await checkInternet();
  
  // TODO: Check if catalog_meta exists in SQLite. 
  // If it does, showLibrary() immediately and sync in background.
  // For now, let's assume we need to sync on startup for the bootstrap phase.
  document.getElementById("setup-screen")?.classList.remove("hidden");
  
  if (isOnline) {
    await syncCatalog();
  } else {
    document.getElementById("setup-error")?.classList.remove("hidden");
  }

  document.getElementById("retry-btn")?.addEventListener("click", async () => {
    await checkInternet();
    if (isOnline) {
      await syncCatalog();
    }
  });
});
