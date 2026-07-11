import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import ePub from "epubjs";
import { applyUITheme } from "./theme";
import { save } from "@tauri-apps/plugin-dialog";
import { convertFileSrc } from '@tauri-apps/api/core';

// Font imports for Vite
import bccPurnoUrl from './fonts/BCC Purno Black Color.ttf?url';
import anekBanglaUrl from './fonts/AnekBangla_Condensed-Medium.ttf?url';
import banglaUrl from './fonts/Bangla.ttf?url';
import banglaKolomUrl from './fonts/Bangla_Kolom_Regular-04-09-2012.ttf?url';
import bornomalaUrl from './fonts/Bornomala-Regular.ttf?url';
import bornopataUrl from './fonts/Bornopata-Regular.ttf?url';
import ekushUrl from './fonts/Ekush-Regular.ttf?url';
import kalpurushUrl from './fonts/kalpurush.ttf?url';

let isOnline = false;
let allBooks: BookListItem[] = [];

// Types
interface BookListItem {
  id: string;
  title: string;
  author: string;
  categories?: string[];
  proofread_status: string;
  is_cached: boolean;
  reading_percent: number | null;
}

interface AuthorItem { id: string; name: string; book_count: number; }
interface CategoryItem { name: string; book_count: number; }

// Number translation helper for Bengali
const enToBn = (num: number | string) => String(num).replace(/\d/g, (d: any) => '০১২৩৪৫৬৭৮৯'[d]);

async function checkInternet() {
  const badge = document.getElementById("connectivity-badge");
  try {
    isOnline = await invoke("check_internet");
    if (!isOnline && badge) {
      badge.textContent = "অফলাইন মোড";
      badge.classList.remove("hidden");
    } else if (badge) {
      badge.classList.add("hidden");
    }
  } catch (e) {
    isOnline = false;
    if (badge) {
      badge.textContent = "অফলাইন মোড";
      badge.classList.remove("hidden");
    }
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
  } catch (e: any) {
    console.error("Sync failed:", e);
    // If it failed, it might be because of no DB and no internet.
    // Try to load books anyway, if it fails, show setup error.
    try {
      const books: BookListItem[] = await invoke("get_books");
      if (books.length > 0) {
        showLibrary();
        return;
      }
    } catch (err) {}
    
    if (setupProgress) setupProgress.classList.add("hidden");
    if (setupError) setupError.classList.remove("hidden");
  }
}


async function showLibrary() {
  document.getElementById("setup-screen")?.classList.add("hidden");
  document.getElementById("library-screen")?.classList.remove("hidden");
  
  await loadCatalogData();
}

async function loadCatalogData() {
  try {
    allBooks = await invoke("get_books");
    renderBookList(allBooks);
    
    const authors: AuthorItem[] = await invoke("get_authors");
    const categories: CategoryItem[] = await invoke("get_categories");
    
    // Update Stats
    document.getElementById("stat-books")!.textContent = enToBn(allBooks.length);
    document.getElementById("stat-authors")!.textContent = enToBn(authors.length);
    document.getElementById("stat-categories")!.textContent = enToBn(categories.length);
    
    // Populate Selects
    const authorSelect = document.getElementById("author-select") as HTMLSelectElement;
    authorSelect.innerHTML = '<option value="">সব লেখক</option>';
    authors.forEach(a => {
      const opt = document.createElement("option");
      opt.value = a.name;
      opt.textContent = `${a.name} (${enToBn(a.book_count)})`;
      authorSelect.appendChild(opt);
    });

    const categorySelect = document.getElementById("category-select") as HTMLSelectElement;
    categorySelect.innerHTML = '<option value="">সব বিষয়শ্রেণী</option>';
    categories.forEach(c => {
      const opt = document.createElement("option");
      opt.value = c.name;
      opt.textContent = `${c.name} (${enToBn(c.book_count)})`;
      categorySelect.appendChild(opt);
    });

  } catch (e) {
    console.error("Failed to load catalog data", e);
  }
}

function renderBookList(books: BookListItem[]) {
  const bookList = document.getElementById("book-grid");
  const resultsCount = document.getElementById("filter-results-count");
  if (!bookList) return;
  
  bookList.innerHTML = "";
  if (resultsCount) resultsCount.textContent = `${enToBn(books.length)} টি বই দেখানো হচ্ছে`;

  for (const book of books) {
    const el = document.createElement("div");
    el.className = "book-card";
    
    // Using custom data attributes for client-side filtering
    el.setAttribute("data-title", book.title.toLowerCase());
    el.setAttribute("data-author", (book.author || "").toLowerCase());
    el.setAttribute("data-categories", (book.categories || []).join(",").toLowerCase());
    el.setAttribute("data-status", book.proofread_status);
    el.setAttribute("data-cached", book.is_cached ? "cached" : "not_cached");

    const badgeClass = book.proofread_status === 'validated' ? 'validated' : 'proofread';
    const badgeText = 'সংশোধিত';

    el.innerHTML = `
      <div class="book-cover-placeholder">
        <span class="status-badge floating-badge ${badgeClass}">${badgeText}</span>
        <div class="spine"></div>
        <h3 class="cover-title">${book.title}</h3>
        <p class="cover-author">${book.author || 'অজ্ঞাত'}</p>
        ${book.reading_percent ? `
        <div style="position: absolute; bottom: 0; left: 0; width: 100%; height: 5px; background: rgba(0,0,0,0.15);">
          <div style="height: 100%; width: ${book.reading_percent}%; background: var(--accent-secondary); border-radius: 0 2px 2px 0;"></div>
        </div>
        ` : ''}
      </div>
      <div class="book-info">
        <h3 class="book-title" title="${book.title}">${book.title}</h3>
        <p class="book-author">${book.author || 'অজ্ঞাত'}</p>
        <div class="book-meta">
          <div class="book-indicators">
            ${book.is_cached 
              ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent-color)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" title="ডাউনলোড করা আছে"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>' 
              : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" title="ডাউনলোড করুন"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>'}
            ${book.reading_percent ? `<span style="font-size:0.8rem; background:var(--accent-color); color:white; padding: 2px 6px; border-radius: 10px;">${enToBn(Math.round(book.reading_percent))}%</span>` : ''}
          </div>
        </div>
      </div>
    `;
    
    el.addEventListener("click", () => openReader(book.id));
    bookList.appendChild(el);
  }
}

function filterBooks() {
  const searchInput = document.getElementById("search-input") as HTMLInputElement;
  const authorSelect = document.getElementById("author-select") as HTMLSelectElement;
  const categorySelect = document.getElementById("category-select") as HTMLSelectElement;
  const statusSelect = document.getElementById("status-select") as HTMLSelectElement;
  const cachedSelect = document.getElementById("cached-select") as HTMLSelectElement;
  
  const searchTerm = searchInput?.value.toLowerCase().trim() || "";
  const selectedAuthor = authorSelect?.value.toLowerCase() || "";
  const selectedCategory = categorySelect?.value.toLowerCase() || "";
  const selectedStatus = statusSelect?.value.toLowerCase() || "";
  const selectedCached = cachedSelect?.value || "";

  const bookCards = document.querySelectorAll(".book-card");
  let visibleCount = 0;

  bookCards.forEach((card: any) => {
    const title = card.getAttribute("data-title") || "";
    const author = card.getAttribute("data-author") || "";
    const categories = card.getAttribute("data-categories") || "";
    const status = card.getAttribute("data-status") || "";
    const cached = card.getAttribute("data-cached") || "";

    const matchesSearch = searchTerm === "" || title.includes(searchTerm) || author.includes(searchTerm);
    const matchesAuthor = selectedAuthor === "" || author === selectedAuthor;
    const matchesCategory = selectedCategory === "" || categories.split(",").includes(selectedCategory);
    const matchesStatus = selectedStatus === "" || status === selectedStatus;
    const matchesCached = selectedCached === "" || cached === selectedCached;

    if (matchesSearch && matchesAuthor && matchesCategory && matchesStatus && matchesCached) {
      card.style.display = "flex";
      visibleCount++;
    } else {
      card.style.display = "none";
    }
  });

  const resultsCount = document.getElementById("filter-results-count");
  if (resultsCount) {
    resultsCount.textContent = `${enToBn(visibleCount)} টি বই দেখানো হচ্ছে`;
  }

  const noResults = document.getElementById("no-results");
  if (noResults) {
    noResults.style.display = visibleCount === 0 ? "block" : "none";
  }
}

// Settings state
async function initSettings() {
  const theme = await invoke("get_setting", { key: "theme" }) as string || "light";
  const font = await invoke("get_setting", { key: "reader_font" }) as string || "'BCC Purno', sans-serif";
  const fontSize = await invoke("get_setting", { key: "reader_font_size" }) as string || "100";
  
  applyUITheme(theme as "light" | "dark" | "sepia");
  
  const themeSelect = document.getElementById("global-theme") as HTMLSelectElement;
  if (themeSelect) themeSelect.value = theme;
  
  const fontSelect = document.getElementById("global-font") as HTMLSelectElement;
  if (fontSelect) fontSelect.value = font;
  
  const fontSizeSlider = document.getElementById("global-font-size") as HTMLInputElement;
  if (fontSizeSlider) fontSizeSlider.value = fontSize;
  const fontSizeVal = document.getElementById("global-font-size-val");
  if (fontSizeVal) fontSizeVal.textContent = enToBn(fontSize) + "%";

  updateCacheSize();
}

async function updateCacheSize() {
  const sizeVal = document.getElementById("cache-size-val");
  if (sizeVal) {
    try {
      const bytes: number = await invoke("get_cache_size");
      const mb = (bytes / (1024 * 1024)).toFixed(2);
      sizeVal.textContent = `${enToBn(mb)} MB`;
    } catch (e) {
      sizeVal.textContent = "ত্রুটি";
    }
  }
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
    if (valEl) valEl.textContent = enToBn(target.value) + "%";
  }
}

// Wire up events
document.addEventListener("DOMContentLoaded", () => {
  initSettings();
  
  document.getElementById("nav-settings")?.addEventListener("click", () => {
    document.getElementById("settings-screen")?.classList.remove("hidden");
  });
  document.getElementById("settings-back")?.addEventListener("click", () => {
    document.getElementById("settings-screen")?.classList.add("hidden");
  });
  
  document.getElementById("nav-about")?.addEventListener("click", () => {
    document.getElementById("about-screen")?.classList.remove("hidden");
  });
  document.getElementById("about-back")?.addEventListener("click", () => {
    document.getElementById("about-screen")?.classList.add("hidden");
  });

  document.getElementById("nav-ack")?.addEventListener("click", () => {
    document.getElementById("ack-screen")?.classList.remove("hidden");
  });
  document.getElementById("ack-back")?.addEventListener("click", () => {
    document.getElementById("ack-screen")?.classList.add("hidden");
  });

  document.getElementById("nav-bookmarks-global")?.addEventListener("click", async () => {
    const list = document.getElementById("global-bookmarks-list");
    if (list) {
      list.innerHTML = "<li>লোড হচ্ছে...</li>";
      document.getElementById("global-bookmarks-screen")?.classList.remove("hidden");
      try {
        const bookmarks: any[] = await invoke("get_all_bookmarks");
        list.innerHTML = "";
        if (bookmarks.length === 0) {
          list.innerHTML = "<li>কোনো বুকমার্ক নেই।</li>";
        }
        for (const b of bookmarks) {
          const li = document.createElement("li");
          const date = new Date(b.created_at).toLocaleDateString("bn-BD");
          li.style.display = "flex";
          li.style.justifyContent = "space-between";
          li.style.alignItems = "center";
          li.style.padding = "10px";
          li.style.borderBottom = "1px solid var(--border-color)";
          li.innerHTML = `
            <div style="flex: 1;">
              <strong>${b.book_title}</strong> - ${b.label || "বুকমার্ক"}<br>
              <small style="color: var(--text-secondary);">${date}</small>
            </div>
            <div class="bookmark-actions">
              <button class="btn btn-sm btn-primary btn-open-bookmark" data-id="${b.id}">খুলুন</button>
              <button class="btn-del-bookmark" data-id="${b.id}">মুছুন</button>
            </div>
          `;
          
          li.querySelector(".btn-open-bookmark")?.addEventListener("click", () => {
              openReader(b.book_id).then(() => {
                  setTimeout(() => {
                      if (currentRendition) currentRendition.display(b.cfi);
                  }, 500); // Give reader a moment to load
              });
              document.getElementById("global-bookmarks-screen")?.classList.add("hidden");
          });

          li.querySelector(".btn-del-bookmark")?.addEventListener("click", async (e: any) => {
              e.stopPropagation();
              if (confirm("এই বুকমার্কটি মুছতে চান?")) {
                  await invoke("delete_bookmark", { id: b.id });
                  document.getElementById("nav-bookmarks-global")?.click(); 
              }
          });
          list.appendChild(li);
        }
      } catch (e) {
        list.innerHTML = "<li>বুকমার্ক লোড করতে ব্যর্থ।</li>";
      }
    }
  });
  document.getElementById("global-bookmarks-back")?.addEventListener("click", () => {
    document.getElementById("global-bookmarks-screen")?.classList.add("hidden");
  });
  
  document.getElementById("search-input")?.addEventListener("input", filterBooks);
  document.getElementById("author-select")?.addEventListener("change", filterBooks);
  document.getElementById("category-select")?.addEventListener("change", filterBooks);
  document.getElementById("status-select")?.addEventListener("change", filterBooks);
  document.getElementById("cached-select")?.addEventListener("change", filterBooks);
  document.getElementById("clear-filters-btn")?.addEventListener("click", () => {
    (document.getElementById("search-input") as HTMLInputElement).value = "";
    (document.getElementById("author-select") as HTMLSelectElement).value = "";
    (document.getElementById("category-select") as HTMLSelectElement).value = "";
    (document.getElementById("status-select") as HTMLSelectElement).value = "";
    (document.getElementById("cached-select") as HTMLSelectElement).value = "";
    filterBooks();
  });
  
  document.getElementById("global-theme")?.addEventListener("change", handleSettingChange);
  document.getElementById("global-font")?.addEventListener("change", handleSettingChange);
  document.getElementById("global-font-size")?.addEventListener("input", handleSettingChange);

  document.getElementById("btn-clear-cache")?.addEventListener("click", async () => {
    if (confirm("আপনি কি নিশ্চিত যে সমস্ত ডাউনলোড করা বই মুছে ফেলতে চান? আপনার পড়ার অগ্রগতি এবং বুকমার্কগুলো সংরক্ষিত থাকবে।")) {
        try {
            await invoke("clear_cache");
            updateCacheSize();
            alert("ক্যাশ সফলভাবে মোছা হয়েছে!");
            loadCatalogData();
        } catch (e) {
            alert("ক্যাশ মুছতে ব্যর্থ: " + e);
        }
    }
  });

  document.getElementById("btn-check-updates")?.addEventListener("click", async () => {
    const statusEl = document.getElementById("update-status");
    if (statusEl) statusEl.textContent = "আপডেট চেক করা হচ্ছে...";
    try {
        const online = await invoke("check_internet");
        if (!online) {
            if (statusEl) statusEl.textContent = "অফলাইন। ইন্টারনেটে যুক্ত হোন।";
            return;
        }
        const summary: any = await invoke("sync_catalog");
        if (summary.books_added_or_updated === 0) {
            if (statusEl) statusEl.textContent = "ক্যাটালগ আপ-টু-ডেট আছে।";
        } else {
            if (statusEl) statusEl.textContent = `আপডেট সম্পন্ন! ${enToBn(summary.books_added_or_updated)} টি পরিবর্তন।`;
            loadCatalogData();
        }
    } catch (e) {
        if (statusEl) statusEl.textContent = "আপডেট ব্যর্থ হয়েছে: " + e;
    }
  });

  document.getElementById("btn-download-all")?.addEventListener("click", async (e: any) => {
    const btn = e.target as HTMLButtonElement;
    btn.disabled = true;
    
    const progContainer = document.getElementById("download-all-progress-container");
    const progBar = document.getElementById("download-all-progress") as HTMLProgressElement;
    const progText = document.getElementById("download-all-text");
    
    if (progContainer) progContainer.classList.remove("hidden");
    if (progText) progText.textContent = "বাকি বইয়ের হিসাব করা হচ্ছে...";

    try {
        const missingIds: string[] = await invoke("get_missing_books");
        if (missingIds.length === 0) {
            if (progText) progText.textContent = "সব বই ইতোমধ্যে ডাউনলোড করা আছে!";
            btn.disabled = false;
            return;
        }

        if (progBar) progBar.max = missingIds.length;
        
        let downloaded = 0;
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
            if (progText) progText.textContent = `${enToBn(downloaded)} / ${enToBn(missingIds.length)} টি ডাউনলোড হয়েছে`;
            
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
        if (progText) progText.textContent = "ডাউনলোড সম্পন্ন!";
        loadCatalogData(); // Refresh UI to show cached indicators
    } catch (err) {
        if (progText) progText.textContent = "বইয়ের তালিকা পেতে সমস্যা হয়েছে: " + err;
    }
    
    btn.disabled = false;
  });
});

// EPUB.JS Reader Integration
let currentBookObj: any = null;
let currentRendition: any = null;
let currentBookId: string | null = null;
let progressThrottle: any = null;

async function downloadAndCacheBook(bookId: string): Promise<boolean> {
  const loadingEl = document.getElementById("reader-loading");
  const progressContainer = document.getElementById("reader-download-container");
  const progressBar = document.getElementById("reader-download-progress") as HTMLProgressElement;
  const progressPercent = document.getElementById("reader-download-percent");
  const loadingText = document.getElementById("reader-loading-text");
  
  if (loadingEl) loadingEl.classList.remove("hidden");
  if (progressContainer) progressContainer.classList.remove("hidden");
  if (loadingText) loadingText.textContent = "বই ডাউনলোড হচ্ছে...";
  
  const unlisten = await listen("download-progress", (event: any) => {
    if (event.payload.book_id === bookId && event.payload.total_bytes > 0) {
      const p = Math.min(100, Math.round((event.payload.bytes_downloaded / event.payload.total_bytes) * 100));
      if (progressBar) progressBar.value = p;
      if (progressPercent) progressPercent.textContent = `${enToBn(p)}%`;
    }
  });

  try {
    await invoke("download_book", { bookId, format: "epub-3" });
    unlisten();
    if (loadingEl) loadingEl.classList.add("hidden");
    if (progressContainer) progressContainer.classList.add("hidden");
    return true;
  } catch (e) {
    console.error("Download failed:", e);
    unlisten();
    if (loadingEl) loadingEl.classList.add("hidden");
    if (progressContainer) progressContainer.classList.add("hidden");
    alert("ডাউনলোড ব্যর্থ হয়েছে: " + e);
    return false;
  }
}

async function openReader(bookId: string) {
    document.getElementById("library-screen")?.classList.add("hidden");
    document.getElementById("reader-screen")?.classList.remove("hidden");
    
    const book = allBooks.find(b => b.id === bookId);

    if (book && !book.is_cached) {
      if (!isOnline) {
        alert("আপনি অফলাইনে আছেন। বইটি ডাউনলোড করতে ইন্টারনেটে যুক্ত হোন।");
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
    if (viewer) viewer.innerHTML = ""; 

    let epubPath = "";
    try {
        epubPath = await invoke("get_cached_epub_path", { bookId });
    } catch (e) {
        alert("ক্যাশ করা ইপাব ফাইল পাওয়া যায়নি: " + e);
        return;
    }

    const url = convertFileSrc(epubPath);
    currentBookObj = ePub(url);

    currentRendition = currentBookObj.renderTo("viewer", {
        width: "100%",
        height: "100%",
        spread: "auto",
        minSpreadWidth: 800,
        manager: "continuous",
        flow: "paginated",
    });

        currentRendition.hooks.content.register(function(contents: any) {
        const doc = contents.document;
        const compStyle = getComputedStyle(document.body);
        doc.documentElement.style.setProperty('--bg-color', compStyle.getPropertyValue('--bg-color').trim());
        doc.documentElement.style.setProperty('--text-color', compStyle.getPropertyValue('--text-primary').trim());
        doc.documentElement.style.setProperty('--accent-color', compStyle.getPropertyValue('--accent-color').trim());

        const style = contents.document.createElement("style");
        style.innerHTML = `
            @font-face { font-family: 'BCC Purno'; src: url('${bccPurnoUrl}') format('truetype'); }
            @font-face { font-family: 'Anek Bangla'; src: url('${anekBanglaUrl}') format('truetype'); }
            @font-face { font-family: 'Bangla'; src: url('${banglaUrl}') format('truetype'); }
            @font-face { font-family: 'Bangla Kolom'; src: url('${banglaKolomUrl}') format('truetype'); }
            @font-face { font-family: 'Bornomala'; src: url('${bornomalaUrl}') format('truetype'); }
            @font-face { font-family: 'Bornopata'; src: url('${bornopataUrl}') format('truetype'); }
            @font-face { font-family: 'Ekush'; src: url('${ekushUrl}') format('truetype'); }
            @font-face { font-family: 'Kalpurush'; src: url('${kalpurushUrl}') format('truetype'); }
            
            html, body { background: transparent !important; color: var(--text-color) !important; }
            body * { color: inherit !important; background-color: transparent !important; background-image: none !important; }
            a { color: var(--accent-color) !important; }
            img, svg { max-width: 100% !important; max-height: 100vh !important; height: auto !important; }
        `;
        contents.document.head.appendChild(style);
        
        const dynStyle = contents.document.createElement("style");
        dynStyle.id = "dynamic-font";
        
        invoke("get_setting", { key: "reader_font" }).then(font => {
           const fontFam = font || "'BCC Purno', sans-serif";
           dynStyle.innerHTML = `body * { font-family: ${fontFam} !important; }`;
           contents.document.head.appendChild(dynStyle);
        });


    });

    const fontSize = await invoke("get_setting", { key: "reader_font_size" }) as string || "100";


    currentRendition.themes.fontSize(`${fontSize}%`);

    setupReaderControls();

    let startLocation = undefined;
    try {
        const progress: any = await invoke("get_reading_progress", { bookId });
        if (progress && progress.cfi) {
            startLocation = progress.cfi;
        }
    } catch (e) {}

    const locEl = document.getElementById("reader-location");
    if (locEl) locEl.textContent = 'লোড হচ্ছে...';

    currentBookObj.ready.then(() => {
        return currentRendition.display(startLocation);
    }).then(() => {
        return currentBookObj.locations.generate(1600);
    }).then(() => {
        console.log("Locations generated");
        if (currentRendition && currentRendition.location && currentRendition.location.start) {
            const percentage = currentBookObj.locations.percentageFromCfi(currentRendition.location.start.cfi);
            const pctDisplay = Math.round(percentage * 100);
            const pBar = document.getElementById("reader-progress-bar");
            if (pBar) pBar.style.width = `${pctDisplay}%`;
            const locEl = document.getElementById("reader-location");
            if (locEl) locEl.textContent = `${enToBn(pctDisplay)}% পড়া হয়েছে`;
        }
    }).catch((e: any) => {
        console.error("Error loading or generating locations", e);
    });

    currentRendition.on("relocated", (location: any) => {
        if (currentBookObj.locations.length() > 0) {
            const percentage = currentBookObj.locations.percentageFromCfi(location.start.cfi);
            const pctDisplay = Math.round(percentage * 100);
            const pBar = document.getElementById("reader-progress-bar");
            if (pBar) pBar.style.width = `${pctDisplay}%`;
            if (locEl) locEl.textContent = `${enToBn(pctDisplay)}% পড়া হয়েছে`;
        }

        if (progressThrottle) clearTimeout(progressThrottle);
        progressThrottle = setTimeout(() => {
            invoke("save_reading_progress", {
                bookId: currentBookId,
                cfi: location.start.cfi,
                percent: currentBookObj.locations.length() > 0 ? Math.round(currentBookObj.locations.percentageFromCfi(location.start.cfi) * 100) : null
            }).catch(console.error);
        }, 2000);
    });
}

function clearEventListeners(id: string) {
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

function setupReaderControls() {
    // Navigation
    clearEventListeners("reader-prev");
    clearEventListeners("reader-next");
    clearEventListeners("reader-back");

    // FIX: Add robust navigation listeners to the replaced buttons
    document.getElementById("reader-prev")?.addEventListener("click", () => {
      if (currentRendition) currentRendition.prev();
    });
    document.getElementById("reader-next")?.addEventListener("click", () => {
      if (currentRendition) currentRendition.next();
    });
    
    // Add keyboard arrow support
    document.addEventListener("keyup", (e) => {
        if (!currentRendition) return;
        if (e.key === "ArrowLeft") currentRendition.prev();
        if (e.key === "ArrowRight") currentRendition.next();
    });

    document.getElementById("reader-back")?.addEventListener("click", closeReader);

    // Font Size
    let currentFontSize = parseInt((document.getElementById("global-font-size") as HTMLInputElement)?.value || "100");
    clearEventListeners("font-decrease");
    document.getElementById("font-decrease")?.addEventListener("click", () => {
        currentFontSize = Math.max(50, currentFontSize - 10);
        currentRendition?.themes.fontSize(`${currentFontSize}%`);
        invoke("set_setting", { key: "reader_font_size", value: currentFontSize.toString() });
    });
    clearEventListeners("font-increase");
    document.getElementById("font-increase")?.addEventListener("click", () => {
        currentFontSize = Math.min(200, currentFontSize + 10);
        currentRendition?.themes.fontSize(`${currentFontSize}%`);
        invoke("set_setting", { key: "reader_font_size", value: currentFontSize.toString() });
    });

    // Font Family
    const fontSwitcher = document.getElementById("font-switcher") as HTMLSelectElement;
    if (fontSwitcher) {
        invoke("get_setting", { key: "reader_font" }).then(val => {
            if (val) fontSwitcher.value = val as string;
        });
        clearEventListeners("font-switcher");
        document.getElementById("font-switcher")?.addEventListener("change", (e: any) => {
            const target = e.target as HTMLSelectElement;
            const iframes = document.getElementById("viewer")?.querySelectorAll("iframe");
            iframes?.forEach(iframe => {
                const doc = iframe.contentDocument;
                if (doc) {
                    let dynStyle = doc.getElementById('dynamic-font');
                    if (dynStyle) {
                        dynStyle.innerHTML = `body * { font-family: ${target.value} !important; }`;
                    }
                }
            });
            invoke("set_setting", { key: "reader_font", value: target.value });
        });
    }

    // View Mode
    const viewModeSelect = document.getElementById("view-mode") as HTMLSelectElement;
    if (viewModeSelect) {
        clearEventListeners("view-mode");
        document.getElementById("view-mode")?.addEventListener("change", (e: any) => {
            const target = e.target as HTMLSelectElement;
            const viewerEl = document.getElementById("viewer");
            if (viewerEl) {
                if (target.value === 'width') {
                    viewerEl.style.maxWidth = '100%';
                } else {
                    viewerEl.style.maxWidth = '1000px';
                }
                setTimeout(() => currentRendition?.resize(), 100);
            }
        });
    }

    // Spread Toggle
    let currentSpread = "auto";
    clearEventListeners("spread-toggle");
    document.getElementById("spread-toggle")?.addEventListener("click", () => {
        if (currentSpread === "auto") currentSpread = "none";
        else if (currentSpread === "none") currentSpread = "always";
        else currentSpread = "auto";
        
        if (typeof currentRendition?.spread === 'function') {
            currentRendition.spread(currentSpread);
        }
    });

    // Theme Toggle
    const themes = ["dark", "light", "sepia"];
    clearEventListeners("theme-toggle");
    
    // Read current theme once when setting up
    let localTheme = "light";
    invoke("get_setting", { key: "theme" }).then(val => {
        if (val) localTheme = val as string;
    });

    document.getElementById("theme-toggle")?.addEventListener("click", () => {
        let idx = themes.indexOf(localTheme);
        if (idx === -1) idx = 0;
        const newTheme = themes[(idx + 1) % themes.length];
        localTheme = newTheme; // Update synchronously
        
        invoke("set_setting", { key: "theme", value: newTheme }); // Background update
        applyUITheme(newTheme as any);

        // Sync CSS variables to all iframes
        const iframes = document.getElementById("viewer")?.querySelectorAll("iframe");
        iframes?.forEach(iframe => {
            const doc = iframe.contentDocument;
            if (doc) {
                const compStyle = getComputedStyle(document.body);
                doc.documentElement.style.setProperty('--bg-color', compStyle.getPropertyValue('--bg-color').trim());
                doc.documentElement.style.setProperty('--text-color', compStyle.getPropertyValue('--text-primary').trim());
                doc.documentElement.style.setProperty('--accent-color', compStyle.getPropertyValue('--accent-color').trim());
            }
        });
    });

    // Fullscreen
    clearEventListeners("fullscreen-btn");
    document.getElementById("fullscreen-btn")?.addEventListener("click", (e) => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(console.log);
        } else {
            if (document.exitFullscreen) document.exitFullscreen();
        }
        if (e.currentTarget instanceof HTMLElement) {
            e.currentTarget.blur();
        }
    });

    // Bookmarks and Export modals
    let currentBookmarks: any[] = [];
    if (currentBookId) {
        invoke("get_bookmarks", { bookId: currentBookId }).then(b => currentBookmarks = b as any[]);
    }

    const updateBookmarkBtn = (cfi: string) => {
        const btn = document.getElementById("btn-bookmark");
        if (!btn) return;
        const svg = btn.querySelector("svg");
        if (!svg) return;
        const isBookmarked = currentBookmarks.some(b => b.cfi === cfi);
        if (isBookmarked) {
            svg.setAttribute("fill", "currentColor");
            btn.setAttribute("title", "বুকমার্ক করা আছে");
        } else {
            svg.setAttribute("fill", "none");
            btn.setAttribute("title", "বুকমার্ক যোগ করুন");
        }
    };

    if (currentRendition) {
        currentRendition.on("relocated", (location: any) => {
            updateBookmarkBtn(location.start.cfi);
        });
    }

    clearEventListeners("btn-bookmark");
    document.getElementById("btn-bookmark")?.addEventListener("click", async () => {
        if (!currentRendition || !currentBookId) return;
        const cfi = currentRendition.location.start.cfi;
        
        // If already bookmarked, maybe they want to remove it? Or just alert.
        const existing = currentBookmarks.find(b => b.cfi === cfi);
        if (existing) {
            if (confirm("এই পেজটি ইতিমধ্যে বুকমার্ক করা আছে। আপনি কি এটি মুছতে চান?")) {
                await invoke("delete_bookmark", { id: existing.id });
                currentBookmarks = currentBookmarks.filter(b => b.id !== existing.id);
                updateBookmarkBtn(cfi);
                alert("বুকমার্ক মোছা হয়েছে!");
            }
            return;
        }

        const label = prompt("বুকমার্কের জন্য একটি লেবেল লিখুন (ঐচ্ছিক):") || "";
        try {
            await invoke("add_bookmark", { bookId: currentBookId, cfi, label });
            currentBookmarks = await invoke("get_bookmarks", { bookId: currentBookId }) as any[];
            updateBookmarkBtn(cfi);
            alert("বুকমার্ক সংরক্ষিত হয়েছে!");
        } catch (e) {
            console.error("Failed to add bookmark", e);
        }
    });

    clearEventListeners("btn-bookmarks-list");
    document.getElementById("btn-bookmarks-list")?.addEventListener("click", async () => {
        if (!currentBookId) return;
        const panel = document.getElementById("bookmarks-panel");
        const list = document.getElementById("bookmarks-list");
        if (panel && list) {
            list.innerHTML = "লোডিং...";
            panel.classList.remove("hidden");
            try {
                const bookmarks: any[] = await invoke("get_bookmarks", { bookId: currentBookId });
                list.innerHTML = "";
                if (bookmarks.length === 0) {
                    list.innerHTML = "<li>কোনো বুকমার্ক নেই।</li>";
                }
                for (const b of bookmarks) {
                    const li = document.createElement("li");
                    const date = new Date(b.created_at).toLocaleDateString("bn-BD");
                    li.style.display = "flex";
                    li.style.justifyContent = "space-between";
                    li.style.alignItems = "center";
                    li.style.padding = "10px";
                    li.style.borderBottom = "1px solid var(--border-color)";
                    li.innerHTML = `
                      <div style="flex: 1;">
                        <strong>${b.label || "বুকমার্ক"}</strong><br>
                        <small style="color: var(--text-secondary);">${date}</small>
                      </div>
                      <div class="bookmark-actions">
                        <button class="btn btn-sm btn-primary btn-open-bookmark">খুলুন</button>
                        <button class="btn-del-bookmark" data-id="${b.id}">মুছুন</button>
                      </div>
                    `;
                    
                    li.querySelector(".btn-open-bookmark")?.addEventListener("click", () => {
                        currentRendition.display(b.cfi);
                        panel.classList.add("hidden");
                    });

                    li.querySelector(".btn-del-bookmark")?.addEventListener("click", async (e: any) => {
                        e.stopPropagation();
                        if (confirm("এই বুকমার্কটি মুছতে চান?")) {
                            await invoke("delete_bookmark", { id: b.id });
                            document.getElementById("btn-bookmarks-list")?.click(); 
                        }
                    });
                    list.appendChild(li);
                }
            } catch (e) {
                list.innerHTML = "<li>বুকমার্ক লোড করতে ব্যর্থ।</li>";
            }
        }
    });

    clearEventListeners("close-bookmarks");
    document.getElementById("close-bookmarks")?.addEventListener("click", () => {
        document.getElementById("bookmarks-panel")?.classList.add("hidden");
    });
    
    clearEventListeners("btn-share");
    document.getElementById("btn-share")?.addEventListener("click", () => {
        document.getElementById("export-modal")?.classList.remove("hidden");
    });
    
    clearEventListeners("close-export");
    document.getElementById("close-export")?.addEventListener("click", () => {
        document.getElementById("export-modal")?.classList.add("hidden");
    });

    clearEventListeners("btn-copy-attribution");
    document.getElementById("btn-copy-attribution")?.addEventListener("click", () => {
        if (!currentBookId) return;
        const book = allBooks.find(b => b.id === currentBookId);
        const title = book ? book.title : "Book";
        const text = `"${title}" - Transcribed by Bengali Wikisource contributors.\nRead it for free on Bengali Wikisource or Bangla Library app.\nLicense: CC BY-SA 3.0`;
        navigator.clipboard.writeText(text).then(() => alert("স্বীকৃতি টেক্সট ক্লিপবোর্ডে কপি হয়েছে!")).catch(err => alert("টেক্সট কপি করতে ব্যর্থ: " + err));
    });

    clearClassEventListeners("btn-export");
    document.querySelectorAll(".btn-export").forEach(btn => {
        btn.addEventListener("click", async (e: any) => {
            if (!currentBookId) return;
            const format = e.target.getAttribute("data-format");
            const book = allBooks.find(b => b.id === currentBookId);
            const title = book ? book.title : "Book";
            
            try {
                const savePath = await save({
                    defaultPath: `${title}.${format}`,
                    filters: [{ name: format.toUpperCase(), extensions: [format] }]
                });
                
                if (savePath) {
                    const loadingEl = document.getElementById("reader-loading");
                    const loadingText = document.getElementById("reader-loading-text");
                    if (loadingEl && loadingText) {
                        loadingText.textContent = "এক্সপোর্ট হচ্ছে...";
                        loadingEl.classList.remove("hidden");
                    }
                    await invoke("export_book", { bookId: currentBookId, format, savePath });
                    alert("এক্সপোর্ট সফল হয়েছে!");
                    if (loadingEl) loadingEl.classList.add("hidden");
                }
            } catch (err) {
                alert("এক্সপোর্ট ব্যর্থ হয়েছে: " + err);
                const loadingEl = document.getElementById("reader-loading");
                if (loadingEl) loadingEl.classList.add("hidden");
            }
        });
    });
}

function closeReader() {
    if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(console.log);
    }
    if (currentBookObj) {
        currentBookObj.destroy();
        currentBookObj = null;
        currentRendition = null;
        currentBookId = null;
    }
    document.getElementById("reader-screen")?.classList.add("hidden");
    document.getElementById("library-screen")?.classList.remove("hidden");
    loadCatalogData(); // refresh to show updated cache status and progress
}

window.addEventListener("DOMContentLoaded", async () => {
  await checkInternet();
  
  document.getElementById("setup-screen")?.classList.remove("hidden");
  
  // Attempt to sync catalog. If it fails, it will attempt to load offline.
  await syncCatalog();

  document.getElementById("retry-btn")?.addEventListener("click", async () => {
    await checkInternet();
    if (isOnline) {
      await syncCatalog();
    }
  });
});
