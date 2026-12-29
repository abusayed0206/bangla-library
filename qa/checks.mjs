// The same walk through the app for every desktop platform.
// `js` evaluates one expression in the page, `shot` saves a screenshot.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const BOOK = "868164"; // ৮০ দিনে ভূপ্রদক্ষিণ, 34 chapters
const text = (selector) => `(document.querySelector(${JSON.stringify(selector)})?.textContent ?? "")`;
const has = (selector, words) => `${text(selector)}.includes(${JSON.stringify(words)})`;
const count = (selector) => `document.querySelectorAll(${JSON.stringify(selector)}).length`;
const click = (selector) => `document.querySelector(${JSON.stringify(selector)}).click()`;
const open = (page) => `(location.href = ${JSON.stringify(page)})`;
const onPage = (name) => `location.pathname.endsWith(${JSON.stringify(name)})`;
const chapter = `document.querySelector("#content")?.shadowRoot?.querySelector(".chapter")`;
const library = `${count("#grid .card")} === 48`;

function waiter({ js, shot }) {
  return async function until(what, seconds, expression) {
    for (let i = 0; i < seconds * 2; i++) {
      if (await js(expression).catch(() => false)) return console.log(`ok  ${what}`);
      await sleep(500);
    }
    await shot("failed").catch(() => {});
    console.log(await js(`location.href + " " + document.body.textContent.replace(/\\s+/g, " ").slice(0, 600)`).catch(String));
    throw new Error(`Timed out waiting for: ${what}`);
  };
}

export async function checkApp({ js, shot }) {
  const until = waiter({ js, shot });
  const fits = (where) => until(`${where} fits the window`, 5, "document.documentElement.scrollWidth <= innerWidth");

  await until("the library", 60, library);
  await until("the Bangla font", 15, `[...document.fonts].some((f) => f.family.includes("Noto Serif Bengali") && f.status === "loaded")`);
  await shot("1-library");
  await fits("the library");

  await js(`(document.querySelector("#q").value = "tagore", document.querySelector("#q").dispatchEvent(new Event("input")))`);
  await until("a search in English for a Bangla name", 5, `${count("#grid .card")} > 20 && ${has("#grid .meta", "রবীন্দ্রনাথ")}`);
  await js(click("#clear"));
  await until("the whole library again", 5, library);
  await js(click("#more"));
  await until("more books", 5, `${count("#grid .card")} === 96`);

  await js(open(`book.html?id=${BOOK}`));
  await until("a book", 20, `${onPage("book.html")} && ${has("h1", "ভূপ্রদক্ষিণ")}`);
  await until("its opening lines and chapters from the server", 40, `${count(".preview")} === 1 && ${count(".chapters a")} > 20`);
  await shot("2-book");
  await fits("a book");
  await js(click(".keep button"));
  await until("the book on the device", 90, has(".keep", "এই যন্ত্রে আছে"));

  await js(click("#main .read"));
  await until("the text of the book", 40, `${onPage("read.html")} && ${chapter}?.textContent.length > 20`);
  await shot("3-reader");
  const goToFourth = async () => {
    await js(click("#open-toc"));
    await js(click("#toc button[data-index='4']"));
    await until("a chapter from the list", 15, `${count("dialog[open]")} === 0 && ${has("#chapter-name", "চতুর্থ পরিচ্ছেদ")}`);
  };
  await goToFourth();
  await js("scrollTo({ top: 1e6, behavior: 'instant' })");
  await until("the next chapter follows by itself", 15, `document.querySelector("#content").shadowRoot.querySelectorAll(".chapter").length > 1`);
  await goToFourth();
  await fits("the reader");

  await js(click("input[name=layout][value=two]"));
  await until("page view", 10, `${chapter}.style.transform.startsWith("translate3d")`);
  // The window changes just after the page: the reader must not go back to the page before
  await js(`(document.querySelector("#next").click(), document.querySelector("main").style.paddingInline = "3rem", true)`);
  await sleep(600);
  await until("the next page", 10, `${chapter}.style.transform.startsWith("translate3d(-")`);
  await until("text on that page", 5, `(() => { const box = document.querySelector("#content").getBoundingClientRect(); return [...${chapter}.querySelectorAll("p")].some((p) => [...p.getClientRects()].some((r) => r.left >= box.left - 2 && r.right <= box.right + 2 && r.height > 10)); })()`);
  await shot("4-pages");
  await js(click("input[name=layout][value=scroll]"));
  await js(click("input[name=theme][value=paper]"));
  await until("the paper theme", 5, `document.documentElement.dataset.theme === "paper"`);

  await js(click("#open-marks"));
  await until("the bookmark box", 5, `document.querySelector("#marks").open`);
  await js(`document.querySelector("#mark-name").value = "পরীক্ষা"`);
  await js(click("#mark-form .button"));
  await until("a bookmark", 10, has("#mark-list", "পরীক্ষা"));
  await shot("5-bookmark");
  await js(`document.querySelector("#marks").close()`);
  await sleep(1000); // the place is saved a moment after the last move

  await js(open("marks.html"));
  await until("the list of bookmarks", 15, `${onPage("marks.html")} && ${has("#books", "পরীক্ষা")} && ${has("#books h2", "ভূপ্রদক্ষিণ")}`);
  await js(open("settings.html"));
  await until("settings with one book on the device", 15, `${onPage("settings.html")} && ${has("#storage", "১টি বই")} && ${has("#version", "০.২")}`);
  // The button must answer: a newer version, or that this is the newest
  await js(click("#look"));
  await until("an answer about new versions", 30, `${count(".update")} === 1 || ${has(".toast", "নতুন সংস্করণ")}`);
  await shot("6-settings");
  await fits("settings");
  await js(open("index.html"));
  await until("the library offers to continue", 15, `${library} && !document.querySelector("#continue").hidden && ${has("#continue", "ভূপ্রদক্ষিণ")}`);
  await shot("7-paper");
}

/** After closing and reopening: the theme, the place, the bookmark and the book are still there. */
export async function checkRestart({ js, shot }) {
  const until = waiter({ js, shot });
  await until("the library after a restart", 60, `${library} && ${has("#continue", "ভূপ্রদক্ষিণ")}`);
  await until("the theme after a restart", 5, `document.documentElement.dataset.theme === "paper"`);
  await js(click("#continue a"));
  await until("the saved place after a restart", 40, `${onPage("read.html")} && ${chapter}?.textContent.length > 200 && ${has("#chapter-name", "চতুর্থ পরিচ্ছেদ")}`);
  await js(open("marks.html"));
  await until("the bookmark after a restart", 15, `${onPage("marks.html")} && ${has("#books", "পরীক্ষা")}`);
}
