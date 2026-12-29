/** Finds a saved place in the book as it is now. Chapter files can get other names when a book is updated. */
export type Spot = { href?: string | null; part: number; progress: number; cfi?: string | null };

/** The chapter file in an address from version 0.1, such as epubcfi(/6/8[c2_name]!/4/2). */
export function chapterOf(cfi?: string | null) {
  const name = cfi?.match(/\[([^\]]+)\]!/)?.[1];
  return name ? `${name}.xhtml` : "";
}

/** `sizes` are the text lengths of the chapters. */
export function locate(spot: Spot, chapters: { href: string }[], sizes: number[]) {
  const saved = chapters.findIndex((c) => c.href === spot.href);
  if (saved >= 0) return { index: saved, part: spot.part };

  const total = sizes.reduce((a, b) => a + b, 0) || 1;
  const target = Math.min(1, Math.max(0, spot.progress)) * total;
  const start = (index: number) => sizes.slice(0, index).reduce((a, b) => a + b, 0);
  // Never 1, which would be the start of the next chapter
  const within = (index: number) => Math.min(0.99, Math.max(0, (target - start(index)) / (sizes[index] || 1)));

  const old = chapters.findIndex((c) => c.href === chapterOf(spot.cfi));
  if (old >= 0) return { index: old, part: within(old) };
  const found = chapters.findIndex((_, i) => target < start(i + 1));
  const index = found >= 0 ? found : chapters.length - 1;
  return { index, part: within(index) };
}
