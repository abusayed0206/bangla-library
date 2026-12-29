import { $, ask, el, info, setTheme, settings, toast } from "./ui.ts";
import { allBooks, checkUpdate, deleteDownload, downloadBook, faultText, getCatalog, setSettings, syncCatalog } from "./api.ts";
import { megabytes, toBn } from "./book.ts";
import { updateBox } from "./update.ts";

const AT_ONCE = 3;
const getAll = $<HTMLButtonElement>("get-all");
const stop = $<HTMLButtonElement>("stop");
const deleteAll = $<HTMLButtonElement>("delete-all");
const sync = $<HTMLButtonElement>("sync");

document.querySelectorAll<HTMLInputElement>("input[name=theme]").forEach((input) => {
  input.checked = input.value === settings.theme;
  input.addEventListener("change", () => {
    settings.theme = input.value;
    setTheme(input.value);
    setSettings(settings).catch((fault) => toast(faultText(fault)));
  });
});

async function show() {
  const { books, downloads } = await allBooks();
  const here = new Set(downloads.map((d) => d.id));
  const left = books.filter((b) => !here.has(b.id));
  const used = downloads.reduce((sum, d) => sum + d.size, 0);
  $("storage").textContent = downloads.length ? `এই যন্ত্রে ${toBn(downloads.length)}টি বই আছে, জায়গা নিয়েছে ${megabytes(used)}।` : "এই যন্ত্রে এখনো কোনো বই নামানো হয়নি।";
  getAll.textContent = left.length ? `বাকি ${toBn(left.length)}টি বই নামান (${megabytes(left.reduce((sum, b) => sum + b.size_bytes, 0))})` : "সব বই নামানো আছে";
  getAll.disabled = !left.length;
  deleteAll.hidden = !downloads.length;

  const { generated_at } = await getCatalog();
  const day = new Date(generated_at).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" });
  $("catalog").textContent = `${toBn(books.length)}টি বই। তালিকাটি ${day} তারিখের। প্রতি মাসে নতুন বই যোগ হয়।`;
  return { left, downloads };
}

let stopped = false;
let working = false;

// shortcut: this page hands out the downloads, so leaving it stops them after the current books; move the queue to Rust if people miss that
getAll.addEventListener("click", async () => {
  const { left } = await show();
  const queue = [...left];
  let done = 0;
  let fault: unknown;
  stopped = false;
  working = true;
  getAll.hidden = deleteAll.hidden = true;
  stop.hidden = $("all").hidden = false;
  const report = () => {
    $<HTMLProgressElement>("all-progress").value = done / left.length;
    $("all-text").textContent = `${toBn(left.length)}টির মধ্যে ${toBn(done)}টি নামানো হয়েছে। এই পাতাটি খোলা রাখুন।`;
  };
  report();
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let book = queue.shift(); book && !stopped; book = queue.shift()) {
        try {
          await downloadBook(book);
          done++;
          report();
        } catch (error) {
          fault = error;
          // One faulty file does not matter to the others. Without a network or space none will work.
          if (error !== "checksum") stopped = true;
        }
      }
    }),
  );
  working = false;
  getAll.hidden = false;
  stop.hidden = $("all").hidden = true;
  await show();
  if (fault) toast(faultText(fault));
  else toast(stopped ? "থামানো হয়েছে।" : "সব বই নামানো হয়েছে।");
});
stop.addEventListener("click", () => (stopped = true));
addEventListener("beforeunload", (e) => working && e.preventDefault());

deleteAll.addEventListener("click", async () => {
  const { downloads } = await show();
  if (!(await ask(`নামানো ${toBn(downloads.length)}টি বই এই যন্ত্র থেকে মুছবেন? কতদূর পড়েছেন আর বুকমার্ক থেকে যাবে।`, "সব মুছুন"))) return;
  try {
    for (const { id } of downloads) await deleteDownload(id);
  } catch (fault) {
    toast(faultText(fault));
  }
  await show();
});

sync.addEventListener("click", async () => {
  sync.disabled = true;
  try {
    toast((await syncCatalog()) ? "তালিকা হালনাগাদ হয়েছে।" : "তালিকাটি হালনাগাদই আছে।");
    await show();
  } catch (fault) {
    toast(faultText(fault));
  }
  sync.disabled = false;
});

$("version").textContent = `সংস্করণ ${toBn(info.version)}`;
if (!info.store) {
  const look = el("button", "outline", "নতুন সংস্করণ আছে কি না দেখুন");
  look.type = "button";
  look.id = "look";
  look.addEventListener("click", async () => {
    look.disabled = true;
    try {
      const found = await checkUpdate();
      if (found) look.replaceWith(updateBox(found));
      else toast("এটিই সবচেয়ে নতুন সংস্করণ।");
    } catch (fault) {
      toast(faultText(fault));
    }
    look.disabled = false;
  });
  $("version").after(el("p", "", look));
}
await show();
