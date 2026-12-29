import { Channel, invoke } from "@tauri-apps/api/core";
import type { Author, Book } from "./book.ts";
import type { Spot } from "./place.ts";

export type Catalog = { generated_at: string; books: Book[]; authors: Author[] };
export type Details = { chapters: { title: string; href: string }[]; preview: string | null };
export type Downloaded = { id: string; sha256: string; size: number; book: Book | null };
export type Place = Spot & { book_id: string; updated_at: number };
export type Mark = Omit<Spot, "progress"> & { id: number; book_id: string; progress: number | null; label: string; created_at: number };
export type AppInfo = { version: string; store: boolean; mobile: boolean; damaged: boolean };
export type Settings = { theme: string; font: string; size: number; line: number; layout: string; width: string };
export type NewVersion = { version: string; install: boolean };
/** What went wrong, as src-tauri/src/error.rs names it */
export type Fault = "network" | "checksum" | "not_downloaded" | "file" | "update" | "other";

type Call = <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

// `npm run dev` in a browser has no Rust side, so a stand-in answers there. The app never contains it.
const call: Call = import.meta.env.DEV && !("__TAURI_INTERNALS__" in window) ? (await import("./dev.ts")).call : invoke;

/** Raw answers arrive as a buffer, or as a list of numbers where the webview cannot pass buffers. */
const bytes = (answer: ArrayBuffer | number[]) => new Uint8Array(answer);

export const appInfo = () => call<AppInfo>("app_info");
export const listDownloads = () => call<Downloaded[]>("list_downloads");
export const deleteDownload = (id: string) => call<void>("delete_download", { id });
export const exportBook = (id: string, name: string) => call<boolean>("export_book", { id, name });
export const getDetails = (id: string, sha256: string) => call<Details>("get_details", { id, sha256 });
export const readBook = async (id: string) => bytes(await call<ArrayBuffer | number[]>("read_book", { id }));
export const listPlaces = () => call<Place[]>("list_places");
export const savePlace = (place: Place) => call<void>("save_place", { place });
export const listMarks = () => call<Mark[]>("list_marks");
export const saveMark = (mark: Mark) => call<number>("save_mark", { mark });
export const checkUpdate = () => call<NewVersion | null>("check_update");
export function installUpdate(report: (part: number) => void) {
  const progress = new Channel<{ done: number; total: number }>();
  progress.onmessage = ({ done, total }) => total && report(done / total);
  return call<void>("install_update", { progress });
}
export const deleteMark = (id: number) => call<void>("delete_mark", { id });

const DEFAULTS: Settings = {
  theme: matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "day",
  font: "Noto Serif Bengali",
  size: 21,
  line: 1.9,
  layout: "scroll",
  width: "narrow",
};

export async function getSettings(): Promise<Settings> {
  const saved = await call<string | null>("get_settings");
  return { ...DEFAULTS, ...(saved ? (JSON.parse(saved) as Partial<Settings>) : {}) };
}
export const setSettings = (settings: Settings) => call<void>("set_settings", { value: JSON.stringify(settings) });

let catalog: Promise<Catalog> | undefined;

/** The catalog from the last sync, or the one that came with the app. */
export function getCatalog(): Promise<Catalog> {
  return (catalog ??= (async () => {
    const own = bytes(await call<ArrayBuffer | number[]>("get_catalog"));
    if (own.length) {
      try {
        return JSON.parse(new TextDecoder().decode(own)) as Catalog;
      } catch (error) {
        console.error(error); // the next sync replaces the file
      }
    }
    return (await fetch("/catalog.json")).json() as Promise<Catalog>;
  })());
}

/** True: there is a new catalog, and getCatalog gives it from now on. */
export async function syncCatalog(): Promise<boolean> {
  const { generated_at } = await getCatalog();
  const isNew = await call<boolean>("sync_catalog", { current: generated_at });
  if (isNew) catalog = undefined;
  return isNew;
}

/** The catalog, and the downloaded books that are no longer in it. */
export async function allBooks() {
  const [{ books, authors }, downloads] = await Promise.all([getCatalog(), listDownloads()]);
  const known = new Set(books.map((b) => b.id));
  const kept = downloads.flatMap((d) => (d.book && !known.has(d.id) ? [d.book] : []));
  return { books: [...books, ...kept], authors, downloads };
}

/** Downloads a book. When the server has a newer edition than our catalog, it gets that one. */
export async function downloadBook(book: Book, report: (part: number) => void = () => {}): Promise<void> {
  const get = (edition: Book) => {
    const progress = new Channel<{ done: number; total: number }>();
    progress.onmessage = ({ done, total }) => total && report(done / total);
    return call<void>("download_book", { book: edition, progress });
  };
  try {
    await get(book);
  } catch (fault) {
    if (fault !== "checksum" || !(await syncCatalog())) throw fault;
    const newer = (await getCatalog()).books.find((b) => b.id === book.id);
    if (!newer) throw fault;
    await get(newer);
  }
}

export function faultText(fault: unknown) {
  switch (fault as Fault) {
    case "network":
      return "ইন্টারনেট সংযোগ নেই, বা সার্ভার সাড়া দিচ্ছে না। একটু পরে আবার চেষ্টা করুন।";
    case "checksum":
      return "ফাইলটি ঠিকমতো আসেনি। একটু পরে আবার চেষ্টা করুন।";
    case "file":
      return "ফাইলটি রাখা যায়নি। যন্ত্রে জায়গা আছে কি না দেখুন।";
    case "update":
      return "নতুন সংস্করণটি বসানো যায়নি। একটু পরে আবার চেষ্টা করুন, বা ওয়েবসাইট থেকে নামিয়ে নিন।";
    case "not_downloaded":
      return "বইটি এই যন্ত্রে নেই। আগে নামিয়ে নিন।";
    default:
      return "কাজটি করা যায়নি। আবার চেষ্টা করুন।";
  }
}
