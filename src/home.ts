import { $, bookPage, coverOf, el, info, readPage, toast } from "./ui.ts";
import { allBooks, checkUpdate, listPlaces, syncCatalog } from "./api.ts";
import { filterCards, KINDS, PAGE_SIZE, shortTitle, toBn, toCards, toEn, type Card, type Filter } from "./book.ts";
import { updateBox } from "./update.ts";

const grid = $<HTMLUListElement>("grid");
const more = $<HTMLButtonElement>("more");
const input = $<HTMLInputElement>("q");
const decade = $<HTMLSelectElement>("decade");
const author = $<HTMLSelectElement>("author");
const proofread = $<HTMLSelectElement>("proofread");
const only = $<HTMLInputElement>("only");
const clear = $<HTMLButtonElement>("clear");
const status = $("status");

const EMPTY = { q: "", kind: -1, decade: "", author: "", proofread: "", only: false };
type State = typeof EMPTY & { count: number; y: number };
const KEY = "library";
const kept: Partial<State> = JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
// Coming back from a book shows the same list at the same place. The name in the header starts over.
const isBack = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "back_forward";
const wanted = new URLSearchParams(location.search).get("author");
const state: State = { ...EMPTY, count: PAGE_SIZE, y: 0, ...(isBack ? kept : {}), ...(wanted && !isBack ? { author: wanted } : {}) };

let cards: Card[] = [];
let here = new Set<string>();
let shown: Card[] = [];

function cardNode(card: Card) {
  const text = el("span", "text", el("strong", "", card.title), el("span", "meta", card.author), el("span", "meta", card.year));
  const link = el("a", "card", coverOf(card), text);
  link.href = bookPage(card.id);
  return el("li", "", link);
}

const isFiltered = () => Object.entries(EMPTY).some(([key, value]) => state[key as keyof typeof EMPTY] !== value);

function show(from = 0) {
  const filter: Filter = { ...state, only: state.only ? here : undefined };
  shown = filterCards(cards, filter);
  const nodes = shown.slice(from, state.count).map(cardNode);
  if (from) {
    grid.append(...nodes);
    nodes[0]?.querySelector("a")?.focus({ preventScroll: true });
  } else grid.replaceChildren(...nodes);
  more.hidden = shown.length <= state.count;
  clear.hidden = !isFiltered();
  status.textContent = shown.length
    ? `${toBn(shown.length)}টি বই`
    : state.only && !here.size
      ? "এই যন্ত্রে এখনো কোনো বই নামানো হয়নি।"
      : "এমন কোনো বই নেই। বানান বদলে দেখুন, বা কোনো ফিল্টার মুছে দিন।";
}

function controls() {
  input.value = state.q;
  decade.value = state.decade;
  author.value = state.author;
  proofread.value = state.proofread;
  only.checked = state.only;
  $("kinds").querySelectorAll("button").forEach((b) => (b.ariaPressed = String(Number(b.dataset.kind) === state.kind)));
}

function change(next: Partial<State>) {
  Object.assign(state, next, { count: PAGE_SIZE });
  controls();
  show();
}

function option(value: string, text: string) {
  const node = el("option", "", text);
  node.value = value;
  return node;
}

async function load() {
  const { books, authors, downloads } = await allBooks();
  cards = toCards(books, authors);
  here = new Set(downloads.map((d) => d.id));
  const decades = [...new Set(cards.map((c) => toEn(c.year).slice(0, 3)).filter((d) => d.length === 3))].sort();
  decade.replaceChildren(option("", "সব"), ...decades.map((d) => option(d, `${toBn(d)}০`)));
  const names = [...new Set(cards.map((c) => c.author).filter(Boolean))].sort((a, b) => a.localeCompare(b, "bn"));
  author.replaceChildren(option("", "সব"), ...names.map((name) => option(name, name)));
  controls();
  show();

  const titles = new Map(books.map((b) => [b.id, shortTitle(b.title)]));
  const reading = (await listPlaces()).filter((p) => p.progress > 0.005 && p.progress < 0.995 && titles.has(p.book_id)).slice(0, 3);
  $("continue").querySelector("ul")!.replaceChildren(
    ...reading.map((p) => {
      const link = el("a", "", el("strong", "", titles.get(p.book_id)!), el("span", "", `${toBn(Math.round(p.progress * 100))}% পড়া হয়েছে`));
      link.href = readPage(p.book_id);
      return el("li", "", link);
    }),
  );
  $("continue").hidden = !reading.length;
}

$("kinds").append(
  ...[["সব"], ...KINDS].map(([name], i) => {
    const button = el("button", "", name as string);
    button.type = "button";
    button.dataset.kind = String(i - 1);
    button.addEventListener("click", () => change({ kind: i - 1 }));
    return button;
  }),
);
input.addEventListener("input", () => change({ q: input.value.trim() }));
$("search").addEventListener("submit", (e) => {
  e.preventDefault();
  input.blur();
});
decade.addEventListener("change", () => change({ decade: decade.value }));
author.addEventListener("change", () => change({ author: author.value }));
proofread.addEventListener("change", () => change({ proofread: proofread.value }));
only.addEventListener("change", () => change({ only: only.checked }));
clear.addEventListener("click", () => change(EMPTY));
more.addEventListener("click", () => {
  const from = state.count;
  state.count += PAGE_SIZE;
  show(from);
});
addEventListener("pagehide", () => sessionStorage.setItem(KEY, JSON.stringify({ ...state, y: scrollY })));

$<HTMLDetailsElement>("filters").open = matchMedia("(min-width: 700px)").matches || [state.decade, state.author, state.proofread, state.only].some(Boolean);
await load();
if (isBack) scrollTo({ top: state.y, behavior: "instant" });
if (info.damaged && !sessionStorage.getItem("damaged")) {
  sessionStorage.setItem("damaged", "1");
  toast("আগের পড়ার তথ্য খোলা যায়নি, তাই নতুন করে শুরু হয়েছে। পুরোনো ফাইলটি মোছা হয়নি।");
}

// Once per start of the app. The library is already on screen, so nobody waits for this.
if (!sessionStorage.getItem("synced")) {
  try {
    const isNew = await syncCatalog();
    sessionStorage.setItem("synced", "1");
    if (isNew) await load();
  } catch (fault) {
    $("offline").hidden = fault !== "network";
  }
}

// Also once per start, and not again after "later"
if (!info.store && !sessionStorage.getItem("update-asked")) {
  const done = () => sessionStorage.setItem("update-asked", "1");
  // Offline or not, the library works. Settings has a button that shows what went wrong.
  const found = await checkUpdate().catch(() => undefined);
  if (found) document.querySelector("main")!.prepend(updateBox(found, done));
  else if (found === null) done();
}
