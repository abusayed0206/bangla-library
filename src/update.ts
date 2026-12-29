import { el, toast } from "./ui.ts";
import { faultText, installUpdate, type NewVersion } from "./api.ts";
import { toBn } from "./book.ts";
import { LATEST } from "./release.ts";

/** Tells about a new version and gets it, by itself where the system allows that. */
export function updateBox({ version, install }: NewVersion, close?: () => void) {
  const words = el("p", "", `নতুন সংস্করণ ${toBn(version)} এসেছে।`);
  const buttons = el("div", "row");
  const box = el("section", "update", words, buttons);
  if (install) {
    const go = el("button", "button", "এখনই হালনাগাদ করুন");
    go.type = "button";
    go.addEventListener("click", async () => {
      const bar = el("progress");
      bar.max = 1;
      bar.ariaLabel = "নতুন সংস্করণ নামানোর অগ্রগতি";
      words.textContent = "নতুন সংস্করণ নামছে। শেষ হলে অ্যাপটি নিজেই আবার খুলবে।";
      buttons.replaceWith(bar);
      try {
        await installUpdate((part) => (bar.value = part));
      } catch (fault) {
        toast(faultText(fault));
        box.replaceWith(updateBox({ version, install: false }, close));
      }
    });
    buttons.append(go);
  } else {
    const link = el("a", "button", "নামানোর পাতা খুলুন");
    link.href = LATEST;
    link.target = "_blank";
    link.rel = "noopener";
    buttons.append(link);
  }
  if (close) {
    const later = el("button", "plain", "পরে");
    later.type = "button";
    later.addEventListener("click", () => {
      box.remove();
      close();
    });
    buttons.append(later);
  }
  return box;
}
