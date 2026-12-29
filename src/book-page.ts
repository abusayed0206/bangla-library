import { $, ask, coverOf, el, readPage, toast } from "./ui.ts";
import { allBooks, deleteDownload, downloadBook, exportBook, faultText, getDetails, listMarks, listPlaces, type Details } from "./api.ts";
import { megabytes, readingTime, shortTitle, toBn, type Book } from "./book.ts";

const LICENSES: Record<string, string> = {
  "Public domain": "পাবলিক ডোমেইন",
  "Public domain in India": "ভারতে পাবলিক ডোমেইন",
  "Public domain in Bangladesh": "বাংলাদেশে পাবলিক ডোমেইন",
  "Public domain (uncertain)": "পাবলিক ডোমেইন (নিশ্চিত নয়)",
};
const FIRST = 12;

const id = new URLSearchParams(location.search).get("id") ?? "";
const main = $("main");
const { books, authors, downloads } = await allBooks();
const book = books.find((b) => b.id === id);
let file = downloads.find((d) => d.id === id);

function outside(address: string, text: string, className = "") {
  const link = el("a", className, text);
  link.href = address;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
}

function button(className: string, text: string, act: () => unknown) {
  const node = el("button", className, text);
  node.type = "button";
  node.addEventListener("click", act);
  return node;
}

/** The line under the read button: get the book, or what to do with it once it is here. */
function keep(book: Book, line: HTMLElement) {
  if (file) {
    const parts: (Node | string)[] = [`এই যন্ত্রে আছে, ${megabytes(file.size)}`];
    // Files from version 0.1 have no checksum in the list, so nothing is offered for them
    if (file.sha256 && file.sha256 !== book.sha256) parts.push(button("outline", "নতুন সংস্করণ নামান", () => get(book, line)));
    parts.push(
      button("plain", "মুছুন", async () => {
        if (!(await ask("বইটি এই যন্ত্র থেকে মুছবেন? কতদূর পড়েছেন আর বুকমার্ক থেকে যাবে।", "মুছুন"))) return;
        try {
          await deleteDownload(id);
          file = undefined;
        } catch (fault) {
          toast(faultText(fault));
        }
        keep(book, line);
      }),
    );
    line.replaceChildren(...parts);
  } else {
    line.replaceChildren(button("outline", `অফলাইনে পড়তে নামান (${megabytes(book.size_bytes)})`, () => get(book, line)));
  }
}

async function get(book: Book, line: HTMLElement) {
  const bar = el("progress");
  bar.max = 1;
  bar.ariaLabel = "বই নামানোর অগ্রগতি";
  line.replaceChildren(bar);
  try {
    await downloadBook(book, (part) => (bar.value = part));
    file = (await allBooks()).downloads.find((d) => d.id === id);
  } catch (fault) {
    toast(faultText(fault));
  }
  keep(book, line);
}

function chapterList(chapters: Details["chapters"]) {
  return el(
    "ol",
    "chapters",
    ...chapters.map((c) => {
      const link = el("a", "", c.title);
      link.href = readPage(id, c.href);
      return el("li", "", link);
    }),
  );
}

async function show(book: Book) {
  const title = shortTitle(book.title);
  document.title = `${title} - বাংলা লাইব্রেরি`;
  const author = authors.find((a) => a.id && a.id === book.author_id);
  const source = `https://bn.wikisource.org/wiki/${encodeURIComponent(book.title.replace(/ /g, "_"))}`;

  const side = el("div", "side", coverOf({ id, title, author: book.author ?? "", cover: book.cover }, `${title} বইয়ের মূল প্রচ্ছদ`));
  if (book.scan_url) side.append(el("p", "", outside(book.scan_url, "পুরো বইয়ের স্ক্যান দেখুন")));

  const by = el("p", "by");
  if (book.author) {
    const link = el("a", "", book.author);
    link.href = `index.html?author=${encodeURIComponent(book.author)}`;
    by.append(link);
    if (author?.birth_year || author?.death_year) by.append(` (${author.birth_year ?? "?"}–${author.death_year ?? ""})`);
  } else by.append("অজ্ঞাত লেখক");
  if (book.publish_year) by.append(`, ${book.publish_year}`);

  const place = (await listPlaces()).find((p) => p.book_id === id && p.progress > 0.005);
  const read = el("a", "button read", place ? "পড়া চালিয়ে যান" : "পড়া শুরু করুন");
  read.href = readPage(id);
  const time = place ? `${toBn(Math.round(place.progress * 100))}% পড়া হয়েছে` : book.word_count ? `পড়তে প্রায় ${readingTime(book.word_count)} লাগবে` : "";
  const line = el("div", "keep");
  keep(book, line);
  const more = el("div");
  const body = el("div", "body", el("h1", "", title), by, el("div", "start", read, el("span", "", time)), line, more);

  const marks = (await listMarks()).filter((m) => m.book_id === id).length;
  if (marks) {
    const link = el("a", "", `এই বইয়ে ${toBn(marks)}টি বুকমার্ক আছে`);
    link.href = `marks.html#${id}`;
    body.append(el("p", "", link));
  }

  const facts = el("dl");
  for (const [name, value] of [
    ["ধরন", book.genres?.join(", ")],
    ["অনুবাদক", book.translator !== book.author && book.translator],
    ["প্রকাশক", book.publisher],
    ["প্রকাশস্থান", book.place],
    ["শব্দ", book.word_count && toBn(book.word_count.toLocaleString("en-IN"))],
    ["স্বত্ব", book.license && (LICENSES[book.license] ?? book.license)],
  ]) {
    if (value) facts.append(el("dt", "", String(name)), el("dd", "", String(value)));
  }
  const credit = `"${title}"${book.author ? `, ${book.author}` : ""}। বাংলা উইকিসংকলন: ${source}`;
  const copy = button("plain", "বইয়ের সূত্র কপি করুন", async () => {
    try {
      await navigator.clipboard.writeText(credit);
      toast("সূত্র কপি হয়েছে।");
    } catch {
      toast("কপি করা যায়নি।");
    }
  });
  body.append(el("section", "", el("h2", "", "বইয়ের তথ্য"), facts, el("div", "row", outside(source, "উইকিসংকলনে মূল পাতা"), copy)));

  const save = button("outline", "EPUB", async () => {
    try {
      if (!file) await get(book, line);
      if (file && (await exportBook(id, title.replace(/[\\/:*?"<>|]/g, " ").trim()))) toast("বইটি রাখা হয়েছে।");
    } catch (fault) {
      toast(faultText(fault));
    }
  });
  const formats = book.download_url ? ["pdf", "mobi", "txt"].map((f) => outside(book.download_url.replace("{format}", f), f.toUpperCase(), "outline")) : [];
  const files = el("section", "", el("h2", "", "ফাইল হিসেবে রাখুন"), el("div", "row", save, ...formats));
  if (formats.length) files.append(el("p", "meta", "PDF, MOBI ও TXT উইকিসংকলন থেকে ব্রাউজারে খোলে। বড় বইয়ে কয়েক মিনিট লাগতে পারে।"));
  body.append(files);
  main.replaceChildren(el("article", "book", side, body));

  try {
    const details = await getDetails(id, book.sha256);
    if (details.preview) more.append(el("p", "preview", details.preview));
    // The first entry is the cover page and the front matter when there are several
    const chapters = details.chapters.length > 1 ? details.chapters.slice(1) : [];
    if (chapters.length) {
      const section = el("section", "", el("h2", "", `অধ্যায় (${toBn(chapters.length)})`), chapterList(chapters.slice(0, FIRST)));
      if (chapters.length > FIRST) section.append(el("details", "", el("summary", "", `বাকি ${toBn(chapters.length - FIRST)}টি অধ্যায় দেখুন`), chapterList(chapters.slice(FIRST))));
      more.append(section);
    }
  } catch (fault) {
    // The page is complete without them, and the reader has its own chapter list
    $("offline").hidden = fault !== "network";
  }
}

if (book) await show(book);
else {
  const link = el("a", "button", "সব বই দেখুন");
  link.href = "index.html";
  main.replaceChildren(el("div", "page", el("h1", "", "বইটি পাওয়া যায়নি"), el("p", "", "বইটি সংগ্রহ থেকে সরানো হয়েছে।"), el("p", "", link)));
}

