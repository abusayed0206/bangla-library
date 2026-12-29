import JSZip from 'jszip';

export type Chapter = { title: string; path: string; href: string };

const TAGS = new Set(
  ('a abbr b bdi bdo big blockquote br caption center cite code col colgroup dd del dfn div dl dt em figcaption figure font ' +
    'h1 h2 h3 h4 h5 h6 hr i img ins kbd li ol p pre q rp rt ruby s section small span strike strong sub sup table tbody td ' +
    'tfoot th thead tr tt u ul var').split(' '),
);
/** Dropped with everything inside. Any other unknown tag is replaced by its content. */
const DROP = new Set('script style link meta title head template iframe object embed form input button textarea select svg math audio video'.split(' '));
const ATTRS = ['class', 'id', 'dir', 'lang', 'colspan', 'rowspan', 'align', 'start', 'value'];
const REMOTE = /url\(|image-set\(|image\(/i;

/** Reads a WSexport EPUB and turns its chapters into safe DOM nodes. */
export class Epub {
  readonly styles = new Map<string, CSSStyleSheet>();
  private images = new Map<string, Promise<string | null>>();

  private constructor(private zip: JSZip, readonly chapters: Chapter[], private base: string) {}

  static async open(data: ArrayBuffer | Uint8Array) {
    const zip = await JSZip.loadAsync(data);
    const nav = Object.keys(zip.files).find((n) => n.endsWith('nav.xhtml'));
    if (!nav) throw new Error('no table of contents');
    const base = nav.slice(0, -'nav.xhtml'.length);
    const toc = parse(await zip.file(nav)!.async('string')).querySelector('nav');
    const chapters: Chapter[] = [];
    for (const a of toc?.querySelectorAll('a[href]') ?? []) {
      const href = a.getAttribute('href')!.split('#')[0];
      const path = base + decode(href);
      if (href === 'title.xhtml' || !zip.file(path) || chapters.some((c) => c.path === path)) continue;
      // The last file lists the volunteers who made the book. Its own title is just "About".
      chapters.push({ title: href === 'about.xhtml' ? 'বইটি যাঁরা তৈরি করেছেন' : (a.textContent ?? '').trim(), path, href });
    }
    if (!chapters.length) throw new Error('no chapters');
    const epub = new Epub(zip, chapters, base);
    const main = zip.file(base + 'main.css');
    if (main) epub.addStyle(await main.async('string'));
    return epub;
  }

  /** Text length of a chapter, to weigh reading progress. */
  async size(index: number) {
    return parse(await this.zip.file(this.chapters[index].path)!.async('string')).body?.textContent?.length ?? 0;
  }

  async chapter(index: number) {
    const doc = parse(await this.zip.file(this.chapters[index].path)!.async('string'));
    for (const style of doc.querySelectorAll('style')) this.addStyle(style.textContent ?? '');
    const section = document.createElement('section');
    section.className = 'chapter mw-parser-output';
    section.dataset.index = String(index);
    section.ariaLabel = this.chapters[index].title;
    const images: Promise<unknown>[] = [];
    if (doc.body) this.copy(doc.body, section, images);
    await Promise.all(images);
    return section;
  }

  dispose() {
    for (const url of this.images.values()) url.then((u) => u && URL.revokeObjectURL(u));
  }

  private addStyle(css: string) {
    if (this.styles.has(css)) return;
    const sheet = new CSSStyleSheet();
    // Constructed sheets ignore @import. Drop url() too, so a book cannot call other servers.
    sheet.replaceSync(css.replace(/\\/g, '').replace(/(url|image-set|image)\([^)]*\)/gi, 'none'));
    this.styles.set(css, sheet);
  }

  private image(src: string) {
    const path = this.base + decode(src);
    let url = this.images.get(path);
    if (!url) {
      const type = /\.png/i.test(path) ? 'image/png' : /\.gif/i.test(path) ? 'image/gif' : /\.svg$/i.test(path) ? 'image/svg+xml' : 'image/jpeg';
      url = this.zip.file(path)?.async('blob').then((b) => URL.createObjectURL(new Blob([b], { type }))) ?? Promise.resolve(null);
      this.images.set(path, url);
    }
    return url;
  }

  private copy(from: Node, to: Node, images: Promise<unknown>[]) {
    for (const node of from.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        to.appendChild(document.createTextNode(node.textContent ?? ''));
        continue;
      }
      if (!(node instanceof Element)) continue;
      const tag = node.localName.toLowerCase();
      if (DROP.has(tag) || node.classList.contains('wikisource-header-template')) continue;
      if (!TAGS.has(tag)) {
        this.copy(node, to, images);
        continue;
      }
      const el = document.createElement(tag);
      for (const name of ATTRS) {
        const value = node.getAttribute(name);
        if (value !== null) el.setAttribute(name, value);
      }
      const style = node.getAttribute('style');
      if (style) {
        el.style.cssText = style;
        if (REMOTE.test(el.style.cssText)) el.removeAttribute('style');
        // Title pages use very large type, which breaks words apart on a phone.
        if (parseFloat(el.style.fontSize) > 170 && el.style.fontSize.endsWith('%')) el.style.fontSize = '170%';
        if (/fixed|sticky/.test(el.style.position)) el.style.position = '';
      }
      if (el instanceof HTMLAnchorElement) this.link(node.getAttribute('href') ?? '', el);
      if (el instanceof HTMLImageElement) {
        el.alt = node.getAttribute('alt') ?? '';
        const src = node.getAttribute('src') ?? '';
        if (/\.svg/i.test(src)) el.classList.add('line-art');
        images.push(
          this.image(src).then((url) => {
            if (!url) return el.remove();
            // Not decode(): it can wait forever for an image that is not on screen yet.
            return new Promise<void>((done) => {
              el.onload = el.onerror = () => done();
              el.src = url;
            });
          }),
        );
      }
      this.copy(node, el, images);
      to.appendChild(el);
    }
  }

  private link(href: string, el: HTMLAnchorElement) {
    const [file, hash = ''] = href.split('#');
    if (/^https?:\/\//i.test(href)) {
      el.href = href;
      el.target = '_blank';
      el.rel = 'noopener noreferrer';
    } else if (!file || this.chapters.some((c) => c.href === file)) {
      el.href = '#' + hash;
      el.dataset.file = file;
      el.dataset.hash = hash;
    }
  }
}

/** A name with a stray % is used as it is. */
function decode(name: string) {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

function parse(source: string) {
  const doc = new DOMParser().parseFromString(source, 'application/xhtml+xml');
  return doc.querySelector('parsererror') ? new DOMParser().parseFromString(source, 'text/html') : doc;
}
