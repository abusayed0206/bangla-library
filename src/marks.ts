import { $, ask, el, readPage, toast } from "./ui.ts";
import { allBooks, deleteMark, faultText, listMarks, type Mark } from "./api.ts";
import { shortTitle, toBn } from "./book.ts";

const { books } = await allBooks();
const titles = new Map(books.map((b) => [b.id, shortTitle(b.title)]));

function row(mark: Mark) {
  const where = mark.progress === null ? "" : `${toBn(Math.round(mark.progress * 100))}%, `;
  const day = mark.created_at ? new Date(mark.created_at).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" }) : "";
  const link = el("a", "", el("strong", "", mark.label || "নাম ছাড়া বুকমার্ক"), el("span", "", where + day));
  link.href = `${readPage(mark.book_id)}&mark=${mark.id}`;
  const remove = el("button", "plain", "মুছুন");
  remove.type = "button";
  remove.addEventListener("click", async () => {
    if (!(await ask("বুকমার্কটি মুছবেন?", "মুছুন"))) return;
    try {
      await deleteMark(mark.id);
      await show();
    } catch (fault) {
      toast(faultText(fault));
    }
  });
  return el("li", "", link, remove);
}

async function show() {
  const byBook = new Map<string, Mark[]>();
  for (const mark of await listMarks()) byBook.set(mark.book_id, [...(byBook.get(mark.book_id) ?? []), mark]);
  $("status").hidden = byBook.size > 0;
  $("status").textContent = "এখনো কোনো বুকমার্ক নেই। বই পড়ার সময় ওপরের বুকমার্ক বোতামে চাপ দিয়ে জায়গাটি রাখুন।";
  $("books").replaceChildren(
    ...[...byBook].map(([id, marks]) => {
      const title = el("h2", "", titles.get(id) ?? "তালিকায় নেই এমন বই");
      title.id = id;
      return el("section", "", title, el("ul", "marks", ...marks.map(row)));
    }),
  );
}

await show();
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
