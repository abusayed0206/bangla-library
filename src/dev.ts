/** Stands in for src-tauri/src when the pages run in a browser. Keeps its data in this tab's local storage. */
import type { Book } from "./book.ts";
import type { Downloaded, Mark, Place } from "./api.ts";

const SERVER = "https://bdlit.sayed.app";
const read = <T>(key: string, fallback: T): T => JSON.parse(localStorage.getItem(`dev.${key}`) ?? "null") ?? fallback;
const write = (key: string, value: unknown) => localStorage.setItem(`dev.${key}`, JSON.stringify(value));
const offline = () => localStorage.getItem("dev.offline") !== null;

const commands: Record<string, (args: any) => unknown> = {
  app_info: () => ({ version: "0.2.0", store: false, mobile: localStorage.getItem("dev.mobile") !== null, damaged: false }),
  get_catalog: () => [],
  sync_catalog: () => {
    if (offline()) throw "network";
    return false;
  },
  get_details: async ({ id, sha256 }) => {
    if (offline()) throw "network";
    return (await fetch(`${SERVER}/details/${id}.json?v=${sha256.slice(0, 16)}`)).json();
  },
  list_downloads: () => read<Downloaded[]>("downloads", []),
  download_book: async ({ book, progress }: { book: Book; progress: { onmessage(step: object): void } }) => {
    if (offline()) throw "network";
    for (const done of [30, 60, 90]) {
      progress.onmessage({ done, total: 100 });
      await new Promise((r) => setTimeout(r, 60));
    }
    const others = read<Downloaded[]>("downloads", []).filter((d) => d.id !== book.id);
    write("downloads", [...others, { id: book.id, sha256: book.sha256, size: book.size_bytes, book }]);
  },
  delete_download: ({ id }) => write("downloads", read<Downloaded[]>("downloads", []).filter((d) => d.id !== id)),
  read_book: async ({ id }) => {
    const kept = read<Downloaded[]>("downloads", []).find((d) => d.id === id);
    if (!kept) throw "not_downloaded";
    return (await fetch(`${SERVER}/books/${id}.epub?v=${kept.sha256.slice(0, 16)}`)).arrayBuffer();
  },
  export_book: () => true,
  list_places: () => read<Place[]>("places", []).sort((a, b) => b.updated_at - a.updated_at),
  save_place: ({ place }) => write("places", [...read<Place[]>("places", []).filter((p) => p.book_id !== place.book_id), place]),
  list_marks: () => read<Mark[]>("marks", []).sort((a, b) => b.created_at - a.created_at),
  save_mark: ({ mark }) => {
    const id = mark.id || Date.now();
    write("marks", [...read<Mark[]>("marks", []).filter((m) => m.id !== id), { ...mark, id }]);
    return id;
  },
  delete_mark: ({ id }) => write("marks", read<Mark[]>("marks", []).filter((m) => m.id !== id)),
  check_update: () => {
    if (offline()) throw "network";
    return read("update", null);
  },
  install_update: async ({ progress }: { progress: { onmessage(step: object): void } }) => {
    for (const done of [20, 60, 100]) {
      progress.onmessage({ done, total: 100 });
      await new Promise((r) => setTimeout(r, 150));
    }
    throw "update";
  },
  get_settings: () => read("settings", null),
  set_settings: ({ value }) => write("settings", value),
};

export const call = async <T>(command: string, args: Record<string, unknown> = {}) => (await commands[command](args)) as T;

// The parts of @tauri-apps/api that look for Tauri themselves: channels, and the window for full screen
let full = false;
Object.assign(window, {
  __TAURI_INTERNALS__: {
    transformCallback: () => 0,
    unregisterCallback: () => {},
    metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
    invoke: async (command: string, args: { value?: boolean }) => {
      if (command.endsWith("|set_fullscreen")) full = args.value ?? false;
      return full;
    },
  },
});
