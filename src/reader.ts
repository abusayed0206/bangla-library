import { getCurrentWindow } from "@tauri-apps/api/window";
import { $, ask, bookPage, el, info, setTheme, settings, toast } from "./ui.ts";
import { allBooks, deleteMark, downloadBook, faultText, listMarks, listPlaces, readBook, saveMark, savePlace, setSettings, type Mark, type Settings } from "./api.ts";
import { readingTime, shortTitle, toBn, type Book } from "./book.ts";
import { Epub } from "./epub.ts";
import { locate, type Spot } from "./place.ts";

const params = new URLSearchParams(location.search);
const bookId = params.get("id") ?? "";
const reader = $("reader");
const host = $("content");
const status = $("status");
const chapterName = $("chapter-name");
const bar = $("bar");
const left = $("left");
const toc = $<HTMLDialogElement>("toc");
const panel = $<HTMLDialogElement>("settings");
// The bar at the top, and on a phone the clock above it
const HEADER = 72 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--safe-top")) || 0);
let words = 0;

/* ---------- Settings ---------- */

function applySettings() {
  setTheme(settings.theme);
  reader.style.setProperty('--font', `'${settings.font}'`);
  reader.style.setProperty('--size', `${settings.size}px`);
  reader.style.setProperty('--line', String(settings.line));
  $('size-value').textContent = toBn(settings.size);
  $<HTMLSelectElement>('font').value = settings.font;
  reader.style.setProperty('--columns', String(columns()));
  reader.dataset.width = settings.width;
  reader.classList.toggle('paged', paged());
  host.classList.toggle('paged', paged());
  document.documentElement.classList.toggle('paged', paged());
  for (const name of ['theme', 'line', 'layout', 'width'] as const) {
    document.querySelectorAll<HTMLInputElement>(`input[name=${name}]`).forEach((i) => (i.checked = i.value === String(settings[name])));
  }
  // Two pages do not fit a small screen, which shows one and keeps the choice.
  if (settings.layout === 'two' && columns() === 1) document.querySelector<HTMLInputElement>('input[value=one]')!.checked = true;
}

type Place = { el: Element; part: number };

/** The paragraph at the top of the screen, and how far into it the reader is. */
function capture(): Place | undefined {
  const box = host.getBoundingClientRect();
  const x = paged() ? box.left + box.width / columns() / 2 : innerWidth / 2;
  const top = paged() ? box.top : HEADER;
  for (const y of [40, 70, 110, 160, 230]) {
    const el = shadow.elementsFromPoint(x, top + y).find((e) => e.matches('p, li, tr, h1, h2, h3, h4, h5, h6, dd, blockquote, img'));
    if (!el) continue;
    if (!paged()) {
      const r = el.getBoundingClientRect();
      return { el, part: (HEADER + 40 - r.top) / r.height };
    }
    // A paragraph that runs over several columns has one box in each.
    const boxes = [...el.getClientRects()];
    const at = boxes.findIndex((r) => r.left <= x && r.right >= x);
    return { el, part: Math.max(0, at) / boxes.length };
  }
}

function reveal(place: Place | undefined) {
  if (!place?.el.isConnected) return;
  if (paged()) {
    measure();
    const boxes = [...place.el.getClientRects()];
    const r = boxes[Math.min(boxes.length - 1, Math.max(0, Math.floor(place.part * boxes.length + 1e-6)))];
    if (r) goTo(Math.floor((r.left - sections()[0].getBoundingClientRect().left + 1) / step), false);
  } else {
    const r = place.el.getBoundingClientRect();
    scrollBy({ top: r.top + place.part * r.height - HEADER - 40, behavior: 'instant' });
    lastY = scrollY;
  }
}

/** Change a setting and keep the line being read where it is. */
async function change(next: Partial<Settings>) {
  const place = capture();
  const wasPaged = paged();
  Object.assign(settings, next);
  if (epub && paged() !== wasPaged) {
    // Page view holds one chapter. Scrolling adds the following ones again.
    turn++;
    const here = place?.el.closest<HTMLElement>('.chapter') ?? sections()[0];
    first = last = Number(here.dataset.index);
    shadow.replaceChildren(here);
    $('earlier').hidden = first === 0;
  }
  applySettings();
  setSettings(settings).catch((fault) => toast(faultText(fault)));
  if (!epub) return;
  if (next.layout) showBars(true);
  reveal(place);
  if (next.font) {
    await document.fonts.load(`${settings.size}px '${settings.font}'`, 'অ').catch(() => {});
    await new Promise(requestAnimationFrame);
    reveal(place);
  }
  moved();
  extend();
}

/* ---------- Page view ---------- */

const GAP = 56;
let page = 0;
let pages = 1;
let step = 1;
let place: Place | undefined;

const paged = () => settings.layout !== 'scroll';
const columns = () => (settings.layout === 'two' && innerWidth >= 800 ? 2 : 1);

function measure() {
  const chapter = sections()[0];
  chapter.style.transition = 'none';
  chapter.style.transform = 'none';
  step = chapter.clientWidth + GAP;
  pages = Math.max(1, Math.ceil((chapter.scrollWidth + GAP - 4) / step));
}

function goTo(target: number, animate = true) {
  page = Math.min(pages - 1, Math.max(0, target));
  const chapter = sections()[0];
  const from = getComputedStyle(chapter).transform;
  const to = `translate3d(${-page * step}px, 0, 0)`;
  chapter.style.transition = 'none';
  chapter.style.transform = to;
  // Before the page slides: during that, the old page is still on the screen
  place = capture();
  if (!animate) return;
  chapter.style.transform = from;
  chapter.getBoundingClientRect(); // so that the browser starts from there
  chapter.style.transition = 'transform .28s cubic-bezier(.2, .7, .3, 1)';
  chapter.style.transform = to;
}

function turnPage(by: 1 | -1) {
  if (page + by >= 0 && page + by < pages) {
    goTo(page + by);
    moved();
  } else if (first + by >= 0 && first + by < epub.chapters.length) {
    open(first + by, by < 0 ? 1 : 0);
  } else {
    goTo(page);
  }
}

/* ---------- The text ---------- */

const shadow = host.attachShadow({ mode: 'open' });
const own = new CSSStyleSheet();
own.replaceSync(`
  :host { display: block; }
  .chapter { padding-bottom: 5rem; text-align: start; line-height: var(--line); overflow-x: clip; overflow-wrap: break-word; }
  :host(.paged) { overflow: clip; overflow-clip-margin: 0; height: 100%; }
  :host(.paged) .chapter { box-sizing: border-box; height: 100%; padding: 0; overflow: visible; columns: var(--columns) auto; column-gap: ${GAP}px; column-fill: auto; will-change: transform; orphans: 2; widows: 2; }
  :host(.paged) .chapter img { max-height: 88vh; max-height: calc(100dvh - 6.5rem - var(--safe-top) - var(--safe-bottom)); object-fit: contain; }
  .chapter a { overflow-wrap: anywhere; }
  .chapter, .chapter * { font-family: var(--font), 'Noto Serif Bengali', serif !important; color: inherit !important; background-color: transparent !important; background-image: none !important; }
  .chapter p { margin: 0 0 .9em; line-height: inherit; }
  .chapter a[href] { color: var(--link) !important; }
  .chapter img { max-width: 100% !important; height: auto !important; }
  .chapter :is(.img-floatleft, .img-floatright) { width: auto !important; }
  .chapter :is(.img-floatleft, .img-floatright, .floatleft, .floatright, .mw-halign-left, .mw-halign-right) img { max-width: min(100%, 34vw) !important; }
  .chapter .line-art { filter: var(--art); }
  .chapter table { max-width: 100%; }
  .pagenum, .ws-noexport { display: none !important; }
`);
let epub: Epub;
let first = 0;
let last = 0;
let sizes: number[] = [];
let turn = 0;
let lastY = 0;

const sections = () => [...shadow.querySelectorAll<HTMLElement>('.chapter')];

let ahead: { index: number; section: Promise<HTMLElement> } | undefined;

async function make(index: number) {
  const section = await (ahead?.index === index ? ahead.section : epub.chapter(index));
  ahead = undefined;
  shadow.adoptedStyleSheets = [...epub.styles.values(), own];
  return section;
}

/** Start at one chapter. The following ones load as the reader gets near them. */
async function open(index: number, part = 0, hash = '') {
  const mine = ++turn;
  const section = await make(index);
  if (mine !== turn) return;
  shadow.replaceChildren(section);
  first = last = index;
  $('earlier').hidden = index === 0;
  if (paged()) {
    measure();
    goTo(Math.floor(part * pages + 1e-6), false);
    const mark = hash && section.querySelector(`[id="${CSS.escape(hash)}"]`);
    if (mark) reveal({ el: mark, part: 0 });
    moved();
    if (index + 1 < epub.chapters.length) ahead = { index: index + 1, section: epub.chapter(index + 1) };
    return;
  }
  const target = hash && section.querySelector(`[id="${CSS.escape(hash)}"]`);
  if (target) target.scrollIntoView({ behavior: 'instant' });
  const top = section.getBoundingClientRect().top + scrollY - HEADER;
  if (!target) scrollTo({ top: index === 0 && !part ? 0 : top + part * section.offsetHeight, behavior: 'instant' });
  lastY = scrollY;
  showBars(true);
  moved();
  await extend();
}

let extending = false;
async function extend() {
  if (extending || paged()) return;
  extending = true;
  try {
  while (!paged() && last + 1 < epub.chapters.length && end.getBoundingClientRect().top < innerHeight * 3) {
    const mine = turn;
    const section = await make(last + 1);
    if (mine !== turn) continue;
    shadow.append(section);
    last++;
  }
  } catch (error) {
    console.error(error);
    toast('পরের অধ্যায়টি খোলা যায়নি।');
  } finally {
    // Without this, one bad chapter would block all that follow
    extending = false;
  }
  $('done').hidden = last + 1 < epub.chapters.length;
}
const end = $('end');

async function earlier() {
  const mine = turn;
  const section = await make(first - 1);
  if (mine !== turn) return;
  const height = document.documentElement.scrollHeight;
  const y = scrollY;
  shadow.prepend(section);
  first--;
  $('earlier').hidden = first === 0;
  // The new chapter goes above the text on screen, so move down by its height.
  scrollTo({ top: y + document.documentElement.scrollHeight - height, behavior: 'instant' });
  lastY = scrollY;
}

function position() {
  const all = sections();
  const here = paged() ? all[0] : all.findLast((s) => s.getBoundingClientRect().top <= HEADER + 8) ?? all[0];
  const box = here.getBoundingClientRect();
  const index = Number(here.dataset.index);
  const part = paged() ? page / pages : Math.min(1, Math.max(0, (HEADER - box.top) / box.height));
  const weight = (i: number) => sizes[i] ?? 1;
  let before = 0;
  let total = 0;
  epub.chapters.forEach((_, i) => {
    if (i < index) before += weight(i);
    total += weight(i);
  });
  const atEnd = last + 1 === epub.chapters.length && (paged() ? page + 1 === pages : innerHeight + scrollY >= document.documentElement.scrollHeight - 4);
  return { index, part, progress: atEnd ? 1 : (before + part * weight(index)) / total };
}

let saving = 0;
function moved() {
  const { index, progress } = position();
  chapterName.textContent = epub.chapters[index].title;
  bar.style.transform = `scaleX(${progress})`;
  const rest = words * (1 - progress);
  left.textContent = `${toBn(Math.round(progress * 100))}%` + (rest > 300 ? `, বাকি ${readingTime(rest)}` : '');
  clearTimeout(saving);
  saving = window.setTimeout(save, 400);
}

function here(): Spot {
  const { index, part, progress } = position();
  return { href: epub.chapters[index].href, part, progress };
}

let ready = false;
function save() {
  // Before the saved place is open, there is nothing to save, and it would overwrite the old one
  if (!ready || !sections().length) return;
  const spot = here();
  savePlace({ ...spot, book_id: bookId, cfi: null, updated_at: Date.now() }).catch((fault) => toast(faultText(fault)));
}

/* ---------- Controls ---------- */

function showBars(show: boolean) {
  reader.classList.toggle('quiet', !show);
}

let frame = 0;
addEventListener(
  'scroll',
  () => {
    if (!epub || frame || paged()) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const y = scrollY;
      if (Math.abs(y - lastY) > 12) {
        showBars(y < lastY || y < 80);
        lastY = y;
      }
      moved();
      extend();
    });
  },
  { passive: true },
);
addEventListener('pagehide', save);
// Android hides its status bar while a book is open
window.SystemBars?.reading(true);
addEventListener('pageshow', () => window.SystemBars?.reading(true));
addEventListener('pagehide', () => window.SystemBars?.reading(false));
document.addEventListener('visibilitychange', () => document.hidden && save());

shadow.addEventListener('click', (e) => {
  const link = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
  if (link?.dataset.hash !== undefined) {
    e.preventDefault();
    const { file, hash } = link.dataset;
    const here = link.closest('.chapter')!;
    const target = !file && hash && here.querySelector(`[id="${CSS.escape(hash)}"]`);
    if (target && paged()) reveal({ el: target, part: 0 });
    else if (target) target.scrollIntoView({ block: 'center', behavior: 'instant' });
    else if (file) open(epub.chapters.findIndex((c) => c.href === file), 0, hash);
  } else if (!link && !getSelection()?.toString()) {
    const x = (e as MouseEvent).clientX / innerWidth;
    if (paged() && !dragged && (x < 0.3 || x > 0.7)) turnPage(x < 0.3 ? -1 : 1);
    else if (!dragged) showBars(reader.classList.contains('quiet'));
  }
});
reader.addEventListener('focusin', (e) => (e.target as Element).closest('header, footer') && showBars(true));

/* Page view: swipe, keys and the arrow buttons. */
let dragged = false;
let grab: { x: number; y: number; at: number } | undefined;
host.addEventListener('pointerdown', (e) => {
  dragged = false;
  if (paged() && epub && e.isPrimary && e.pointerType !== 'mouse') grab = { x: e.clientX, y: e.clientY, at: e.timeStamp };
});
host.addEventListener('pointermove', (e) => {
  if (!grab || !e.isPrimary) return;
  const dx = e.clientX - grab.x;
  if (!dragged && Math.abs(dx) < 8) return;
  dragged = true;
  const chapter = sections()[0];
  chapter.style.transition = 'none';
  chapter.style.transform = `translate3d(${-page * step + dx}px, 0, 0)`;
});
for (const type of ['pointerup', 'pointercancel'] as const) {
  host.addEventListener(type, (e) => {
    if (!grab || !e.isPrimary) return;
    const dx = e.clientX - grab.x;
    const fast = Math.abs(dx) / (e.timeStamp - grab.at) > 0.3;
    grab = undefined;
    if (!dragged) return;
    if (type === 'pointerup' && (Math.abs(dx) > innerWidth / 4 || (fast && Math.abs(dx) > 24))) turnPage(dx < 0 ? 1 : -1);
    else goTo(page);
  });
}
addEventListener('keydown', (e) => {
  if (!paged() || !epub || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  const onButton = (e.target as Element).closest?.('button, a, select, input');
  const by = ['ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey && !onButton) ? 1
    : ['ArrowLeft', 'PageUp'].includes(e.key) || (e.key === ' ' && e.shiftKey && !onButton) ? -1 : 0;
  if (!by) return;
  e.preventDefault();
  turnPage(by);
});
$('next').addEventListener('click', () => epub && turnPage(1));
$('previous').addEventListener('click', () => epub && turnPage(-1));
new ResizeObserver(() => {
  applySettings();
  if (epub && paged() && sections().length) {
    if (place?.el.isConnected) reveal(place);
    else {
      // Too little text on this page to know the place by
      measure();
      goTo(page, false);
    }
    moved();
  }
}).observe(host);

// The webviews of Tauri do not all know web pages in full screen, so the window itself does it.
const full = $<HTMLButtonElement>('full');
full.hidden = info.mobile;
async function setFull(on?: boolean) {
  const app = getCurrentWindow();
  const next = on ?? !(await app.isFullscreen());
  await app.setFullscreen(next);
  full.ariaPressed = String(next);
  reader.classList.toggle('full', next);
}
full.addEventListener('click', () => setFull());
addEventListener('keydown', (e) => {
  if (info.mobile) return;
  if (e.key === 'F11') {
    e.preventDefault();
    setFull();
  } else if (e.key === 'Escape' && full.ariaPressed === 'true' && !document.querySelector('dialog[open]')) setFull(false);
});

/* Bookmarks */
const markBox = $<HTMLDialogElement>('marks');
const markName = $<HTMLInputElement>('mark-name');

/** The first words on the screen, as a name for the bookmark. */
function firstWords() {
  const text = capture()?.el.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  return text.length > 60 ? `${text.slice(0, 60).replace(/ [^ ]*$/, '')}…` : text;
}

async function goToSpot(spot: Spot) {
  const { index, part } = locate(spot, epub.chapters, sizes);
  await open(index, part);
}

async function showMarks() {
  const marks = (await listMarks()).filter((m) => m.book_id === bookId);
  $('no-marks').hidden = marks.length > 0;
  $('mark-list').replaceChildren(
    ...marks.map((mark) => {
      const go = el('button', 'go', el('strong', '', mark.label || 'নাম ছাড়া বুকমার্ক'), el('span', '', mark.progress === null ? '' : `${toBn(Math.round(mark.progress * 100))}%`));
      go.type = 'button';
      go.addEventListener('click', () => {
        markBox.close();
        goToMark(mark);
      });
      const remove = el('button', 'plain', 'মুছুন');
      remove.type = 'button';
      remove.addEventListener('click', async () => {
        if (!(await ask('বুকমার্কটি মুছবেন?', 'মুছুন'))) return;
        await deleteMark(mark.id).catch((fault) => toast(faultText(fault)));
        await showMarks();
      });
      return el('li', '', go, remove);
    }),
  );
}

/** Bookmarks from version 0.1 know only an address inside the old file. The first visit gives them a real place. */
async function goToMark(mark: Mark) {
  await goToSpot({ ...mark, progress: mark.progress ?? 0 });
  if (!mark.href) {
    const { href, part, progress } = here();
    await saveMark({ ...mark, href, part, progress }).catch(() => {});
  }
}

$('open-marks').addEventListener('click', async () => {
  markName.value = firstWords();
  await showMarks();
  markBox.showModal();
});
$('mark-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await saveMark({ ...here(), id: 0, book_id: bookId, label: markName.value.trim(), cfi: null, created_at: Date.now() });
    await showMarks();
    toast('বুকমার্ক রাখা হয়েছে।');
  } catch (fault) {
    toast(faultText(fault));
  }
});

$('earlier').addEventListener('click', earlier);
$('open-toc').addEventListener('click', () => {
  const { index } = position();
  toc.querySelectorAll('button[data-index]').forEach((b) => {
    if (Number((b as HTMLElement).dataset.index) === index) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  });
  toc.showModal();
  toc.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
});
toc.addEventListener('click', (e) => {
  const item = (e.target as Element).closest<HTMLElement>('button[data-index]');
  if (item) open(Number(item.dataset.index));
  if (item || e.target === toc) toc.close();
});

const resize = (by: number) => change({ size: Math.min(36, Math.max(15, settings.size + by)) });
$('smaller').addEventListener('click', () => resize(-1.5));
$('larger').addEventListener('click', () => resize(1.5));
$('font').addEventListener('change', (e) => change({ font: (e.target as HTMLSelectElement).value }));
$('open-settings').addEventListener('click', () => panel.showModal());
for (const box of [panel, markBox]) box.addEventListener('click', (e) => e.target === box && box.close());
$('settings').addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  if (input.name === 'theme') change({ theme: input.value });
  if (input.name === 'layout') change({ layout: input.value });
  if (input.name === 'width') change({ width: input.value });
  if (input.name === 'line') change({ line: Number(input.value) });
});

/* ---------- Start ---------- */

async function bytesOf(book: Book) {
  try {
    return await readBook(bookId);
  } catch (fault) {
    if (fault !== 'not_downloaded') throw fault;
  }
  await downloadBook(book, (part) => (status.textContent = `বই আসছে, ${toBn(Math.round(part * 100))}%`));
  return readBook(bookId);
}

async function measureChapters() {
  const measured: number[] = [];
  for (let i = 0; i < epub.chapters.length; i++) {
    measured.push(await epub.size(i));
    // Lets the page draw and scroll in between
    if (i % 8 === 7) await new Promise((r) => setTimeout(r));
  }
  sizes = measured;
}

async function start() {
  $('failed').hidden = true;
  status.hidden = false;
  try {
    const book = (await allBooks()).books.find((b) => b.id === bookId);
    if (!book) return location.replace(bookPage(bookId));
    const title = shortTitle(book.title);
    document.title = `${title} - বাংলা লাইব্রেরি`;
    $('title').textContent = title;
    $<HTMLAnchorElement>('back').href = bookPage(bookId);
    words = book.word_count ?? 0;
    epub = await Epub.open(await bytesOf(book));
    toc.querySelector('ol')!.replaceChildren(
      ...epub.chapters.map((c, i) => {
        const button = el('button', '', c.title);
        button.type = 'button';
        button.dataset.index = String(i);
        return el('li', '', button);
      }),
    );
    const chapter = epub.chapters.findIndex((c) => c.href === params.get('c'));
    const mark = (await listMarks()).find((m) => String(m.id) === params.get('mark') && m.book_id === bookId);
    const saved = (await listPlaces()).find((p) => p.book_id === bookId);
    // The address names a chapter or a bookmark only when the reader picked one. Without it, a reload returns to the saved place.
    history.replaceState(null, '', `${location.pathname}?id=${encodeURIComponent(bookId)}`);
    const spot = mark ?? saved;
    const known = chapter >= 0 || !spot || epub.chapters.some((c) => c.href === spot.href);
    if (!known) await measureChapters();
    status.hidden = true;
    if (chapter >= 0) await open(chapter);
    else if (mark) await goToMark(mark);
    else if (saved) await goToSpot(saved);
    else await open(0);
    ready = true;
    for (const id of ['open-toc', 'open-marks']) $<HTMLButtonElement>(id).disabled = false;
    if (known) await measureChapters();
    moved();
  } catch (fault) {
    console.error(fault);
    status.hidden = true;
    if (!ready) {
      $('fault').textContent = typeof fault === 'string' ? faultText(fault) : 'বইটি খোলা যায়নি। ফাইলটি ত্রুটিপূর্ণ হতে পারে।';
      $('failed').hidden = false;
    }
  }
}

$('retry').addEventListener('click', start);
applySettings();
start();
