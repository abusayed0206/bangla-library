import "./global.css";
import { appInfo, getSettings } from "./api.ts";
import type { Card } from "./book.ts";

declare global {
  interface Window {
    goBack?: () => boolean;
    /** Android only, from MainActivity in scripts/android-init.sh */
    SystemBars?: { dark(on: boolean): void; reading(on: boolean): void; top(): number; bottom(): number };
  }
}

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Builds an element. Text always goes in as text, so nothing from the catalog can become markup. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", ...content: (Node | string)[]) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...content);
  return node;
}

export const bookPage = (id: string) => `book.html?id=${encodeURIComponent(id)}`;
export const readPage = (id: string, chapter = "") => `read.html?id=${encodeURIComponent(id)}${chapter && `&c=${encodeURIComponent(chapter)}`}`;

function cloth(title: string, author: string) {
  const cover = el("span", "cover cloth", el("b", "", title), el("span", "", author));
  cover.ariaHidden = "true";
  return cover;
}

/** The scanned cover, or a plain one when there is none or the device is offline. */
export function coverOf({ id, title, author, cover }: Pick<Card, "id" | "title" | "author" | "cover">, alt = "") {
  if (!cover) return cloth(title, author);
  const image = el("img", "cover");
  image.loading = "lazy";
  image.decoding = "async";
  image.alt = alt;
  [image.width, image.height] = cover;
  image.addEventListener("error", () => image.replaceWith(cloth(title, author)));
  image.src = `https://bdlit.sayed.app/covers/${id}.webp`;
  return image;
}

export function setTheme(theme: string) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("theme", theme);
  window.SystemBars?.dark(theme === "night");
}

/** Asks before something is deleted. */
export function ask(question: string, yes: string) {
  const box = el("dialog", "ask");
  const form = el("form", "", el("p", "", question));
  form.method = "dialog";
  const no = el("button", "plain", "না, থাক");
  const go = el("button", "button danger", yes);
  go.value = "yes";
  form.append(el("div", "actions", no, go));
  box.append(form);
  document.body.append(box);
  return new Promise<boolean>((resolve) => {
    box.addEventListener("close", () => {
      resolve(box.returnValue === "yes");
      box.remove();
    });
    box.showModal();
  });
}

let toastTimer = 0;
export function toast(text: string) {
  const box = document.querySelector<HTMLElement>(".toast") ?? document.body.appendChild(el("p", "toast"));
  box.role = "status";
  box.textContent = text;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (box.hidden = true), 5000);
}

/**
 * Android's Back button: MainActivity (scripts/android-init.sh) calls this, and leaves the app on false.
 */
const isHome = /\/(index\.html)?$/.test(location.pathname);
window.goBack = () => {
  const open = document.querySelector<HTMLDialogElement>("dialog[open]");
  if (open) open.close();
  else if (isHome) return false;
  else if (history.length > 1) history.back();
  else location.href = "index.html";
  return true;
};

export const settings = await getSettings();
export const info = await appInfo();
setTheme(settings.theme);
document.documentElement.classList.toggle("mobile", info.mobile);
