// Pictures for the stores and the README.
// `js` evaluates one expression in the page, `shot` saves a picture.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function takeScreens({ js, shot }) {
  const until = async (what, expression) => {
    for (let i = 0; i < 80; i++) {
      if (await js(expression).catch(() => false)) return;
      await sleep(250);
    }
    throw new Error(`Timed out waiting for: ${what}`);
  };
  const click = (selector) => js(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const open = (page) => js(`(location.href = ${JSON.stringify(page)})`);
  const theme = async (name) => {
    await open("settings.html");
    await until("settings", `document.querySelector("#version")?.textContent.length > 3`);
    await click(`[name=theme][value=${name}]`);
    await sleep(500);
  };
  const library = `document.querySelectorAll("#grid .card").length === 48`;
  const text = `document.querySelector("#content")?.shadowRoot?.querySelector(".chapter")?.textContent.length > 20`;

  await theme("day");
  await open("index.html");
  await until("the library", library);
  await sleep(4000); // covers
  await shot("1-library");
  await open("book.html?id=830148");
  await until("a book", `document.querySelectorAll(".chapters a").length > 10`);
  await sleep(1500);
  await shot("2-book");
  await open("read.html?id=868164");
  await until("the reader", text);
  await click("#open-toc");
  await click("#toc button[data-index='4']");
  await until("a chapter", `document.querySelector("#chapter-name").textContent.includes("চতুর্থ")`);
  await click("input[name=layout][value=two]");
  await sleep(1500);
  await shot("3-two-pages");
  await click("input[name=layout][value=one]");
  await click("input[name=theme][value=paper]");
  await sleep(1000);
  await shot("4-paper");
  await click("#open-settings");
  await sleep(500);
  await shot("5-text-settings");
  await js(`document.querySelector("#settings").close()`);
  await click("input[name=layout][value=scroll]");
  await theme("night");
  await open("index.html");
  await until("the library", library);
  await sleep(3000);
  await shot("6-night");
}
