export type Book = {
  id: string;
  title: string;
  author?: string | null;
  author_id?: string;
  translator?: string;
  publish_year?: string | null;
  publisher?: string;
  place?: string;
  license?: string;
  genres?: string[];
  proofread_status?: string;
  word_count?: number;
  size_bytes: number;
  sha256: string;
  download_url: string;
  scan_url?: string;
  cover?: [number, number];
};
export type Author = { id: string | null; name: string; name_en?: string | null; birth_year?: string | null; death_year?: string | null };

/** The short form of a book that the library lists and searches. */
export type Card = {
  id: string;
  title: string;
  author: string;
  authorEn: string;
  year: string;
  kinds: number[];
  proofread: string;
  cover?: [number, number];
};

export const PAGE_SIZE = 48;
export const KINDS: [string, RegExp][] = [
  ["উপন্যাস", /উপন্যাস/],
  ["গল্প", /গল্প|রূপকথা|উপকথা/],
  ["কবিতা", /কাব্য|কবিতা|রুবাই/],
  ["নাটক", /নাট|প্রহসন/],
  ["অপরাধ ও রহস্য", /অপরাধ|গোয়েন্দা|গোয়েন্দা|রহস্য/],
  ["জীবনী ও স্মৃতি", /জীবনী|স্মৃতিকথা|চিঠি/],
  ["ভ্রমণ", /ভ্রমণ/],
  ["প্রবন্ধ", /প্রবন্ধ|সমালোচনা/],
  ["ছোটদের", /শিশুতোষ|রূপকথা/],
];

export const toBn = (value: number | string) => String(value).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[+d]);
export const toEn = (value: string) => value.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));

/** Wikisource adds the author or year in brackets to tell editions apart. */
export const shortTitle = (title: string) => title.replace(/\s*\([^)]*\)$/, "");

/** Reading time at 180 words a minute. */
export function readingTime(words: number) {
  const minutes = words / 180;
  return minutes < 55 ? `${toBn(Math.max(5, Math.round(minutes / 5) * 5))} মিনিট` : `${toBn(Math.round(minutes / 60))} ঘণ্টা`;
}

export function megabytes(bytes: number) {
  const size = bytes / 1024 / 1024;
  return `${toBn(size < 10 ? size.toFixed(1) : Math.round(size))} MB`;
}

export function toCards(books: Book[], authors: Author[]): Card[] {
  const english = new Map(authors.map((a) => [a.id, a.name_en ?? ""]));
  // The catalog is alphabetical. Mix it so the first screen shows a range of books, in a stable order.
  const mix = (b: Book) => (Number(b.id) * 2654435761) % 4294967296;
  return [...books]
    .sort((a, b) => Number(!!b.cover) - Number(!!a.cover) || mix(a) - mix(b))
    .map((b) => ({
      id: b.id,
      title: shortTitle(b.title),
      author: b.author ?? "",
      authorEn: (b.author_id && english.get(b.author_id)) || "",
      year: b.publish_year ?? "",
      kinds: KINDS.flatMap(([, match], i) => ((b.genres ?? []).some((g) => match.test(g)) ? [i] : [])),
      proofread: b.proofread_status ?? "",
      cover: b.cover,
    }));
}

/** An empty string or -1 leaves that filter out. `only` holds the books on the device. */
export type Filter = { q: string; kind: number; decade: string; author: string; proofread: string; only?: Set<string> };

const plain = (s: string) => s.normalize("NFC").toLowerCase();

export function filterCards(cards: Card[], { q, kind, decade, author, proofread, only }: Filter) {
  const words = plain(q).split(/\s+/).filter(Boolean);
  return cards.filter((c) => {
    if (kind >= 0 && !c.kinds.includes(kind)) return false;
    if (decade && !toEn(c.year).startsWith(decade)) return false;
    if (author && c.author !== author) return false;
    if (proofread && c.proofread !== proofread) return false;
    if (only && !only.has(c.id)) return false;
    const text = plain(`${c.title} ${c.author} ${c.authorEn}`);
    return words.every((w) => text.includes(w));
  });
}
