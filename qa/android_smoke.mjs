// Drives the debug app on a running emulator through the WebView's DevTools connection.
// Usage: node qa/android_smoke.mjs <file.apk> <screenshot folder>
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const [apk, out] = process.argv.slice(2);
const APP = "app.sayed.banglalibrary";
const adb = (...args) => execFileSync("adb", args, { maxBuffer: 1 << 26 });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shot = (name) => writeFileSync(`${out}/${name}.png`, adb("exec-out", "screencap", "-p"));
const running = () => {
  try {
    return adb("shell", "pidof", APP).toString().trim();
  } catch {
    return "";
  }
};

async function until(what, seconds, check) {
  for (let i = 0; i < seconds; i++) {
    const value = await Promise.resolve().then(check).catch(() => null);
    if (value) {
      console.log(`ok  ${what}`);
      return value;
    }
    await sleep(1000);
  }
  if (!running()) console.log("The app is not running");
  shot("failed");
  console.log("last tap:", await js("window.lastTap").catch(String));
  throw new Error(`Timed out waiting for: ${what}`);
}

mkdirSync(out, { recursive: true });
// A slow emulator shows "Pixel Launcher isn't responding" over the app
adb("shell", "settings", "put", "global", "hide_error_dialogs", "1");
// Android's WebView uses the fonts of Google Play services, and Android closes an app together with a service
// it uses. On a fresh emulator Play services often restart. Only on an emulator: a real phone needs them.
if (adb("get-serialno").toString().startsWith("emulator-")) {
  // Other apps then complain in pop-ups, which would bring back the status bar and lie over the page
  adb("shell", "settings", "put", "global", "heads_up_notifications_enabled", "0");
  adb("shell", "pm", "disable-user", "--user", "0", "com.google.android.gms");
}
adb("install", "-r", apk);
adb("shell", "am", "start", "-W", "-n", `${APP}/.MainActivity`);

const pid = await until("the app process", 30, running);
adb("forward", "tcp:9222", `localabstract:webview_devtools_remote_${pid}`);
const page = await until("the app page", 60, async () =>
  (await (await fetch("http://127.0.0.1:9222/json")).json()).find((p) => p.type === "page"));

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => Object.assign(socket, { onopen: resolve, onerror: reject }));
let id = 0;
const js = (expression) =>
  new Promise((resolve, reject) => {
    const mine = ++id;
    const onMessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.id !== mine) return;
      socket.removeEventListener("message", onMessage);
      const { result, exceptionDetails } = message.result;
      exceptionDetails ? reject(new Error(exceptionDetails.exception.description)) : resolve(result.value);
    };
    socket.addEventListener("message", onMessage);
    setTimeout(() => reject(new Error("The app stopped answering")), 15000);
    socket.send(JSON.stringify({ id: mine, method: "Runtime.evaluate", params: { expression, returnByValue: true } }));
  });
// Real taps, not click(): the WebView skips history entries that were made without one.
async function tap(selector) {
  await js(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: "center", behavior: "instant" })`);
  // Where a tap would land, or "" while something else is there
  const target = () => js(`{
    const element = document.querySelector(${JSON.stringify(selector)});
    const box = element.getBoundingClientRect();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    element.contains(document.elementFromPoint(x, y)) ? [x * devicePixelRatio, y * devicePixelRatio].join(" ") : "";
  }`);
  let point = "";
  await until(`${selector} is still`, 15, async () => {
    const before = point;
    point = await target();
    // Not while the system shows its own animation: it would swallow the tap
    const front = /topResumedActivity.*app\.sayed\.banglalibrary/.test(adb("shell", "dumpsys", "activity", "activities").toString());
    return front && point && point === before;
  });
  adb("shell", "input", "tap", ...point.split(" ").map((n) => String(Math.round(Number(n)))));
}
// The page must not scroll behind the clock
const strip = async (where) => {
  const height = await js(`parseFloat(getComputedStyle(document.body, "::before").height) * devicePixelRatio`);
  if (!(height >= 60)) throw new Error(`${where} scrolls behind the status bar (${height}px)`);
};
const statusBar = () => !/type=statusBars[^\n]*visible=false/.test(adb("shell", "dumpsys", "window", "displays").toString());
// At the end of a page, its last line must be above the bar with the pages
const ends = (where) =>
  // Again and again, because a page grows while its chapters load
  until(`the end of ${where} above the bottom bar`, 20, async () => {
    await js(`scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })`);
    await sleep(500);
    return js(`document.querySelector("main").lastElementChild.getBoundingClientRect().bottom <= document.querySelector("header.top nav").getBoundingClientRect().top`);
  });
const count = (selector) => `document.querySelectorAll(${JSON.stringify(selector)}).length`;
const back = () => adb("shell", "input", "keyevent", "KEYCODE_BACK");
const fits = async (where) => {
  const overflow = await js("document.documentElement.scrollWidth - innerWidth");
  if (overflow > 0) throw new Error(`${where} is ${overflow}px wider than the screen`);
};
const text = (selector) => `(document.querySelector(${JSON.stringify(selector)})?.textContent ?? "")`;
const has = (selector, words) => `${text(selector)}.includes(${JSON.stringify(words)})`;
const onPage = (name) => `location.pathname.endsWith(${JSON.stringify(name)})`;
const chapter = `document.querySelector("#content")?.shadowRoot?.querySelector(".chapter")`;
const library = `${count("#grid .card")} === 48`;
const activities = () => adb("shell", "dumpsys", "activity", "activities").toString();
const inFront = () => /topResumedActivity.*app\.sayed\.banglalibrary/.test(activities());

await until("the library", 120, () => js(library));
await sleep(4000); // the emulator paints it late
shot("1-library");
await fits("The library");
const top = await js(`document.querySelector(".site-name").getBoundingClientRect().top * devicePixelRatio`);
console.log(`    the name starts at ${top}px`);
if (top < 60) throw new Error("The name of the app is under the status bar");
await strip("The library");

await js(`(document.querySelector("#q").value = "tagore", document.querySelector("#q").dispatchEvent(new Event("input")))`);
await until("a search in English for a Bangla name", 10, () => js(`${count("#grid .card")} > 20 && ${has("#grid .meta", "রবীন্দ্রনাথ")}`));
await js(`document.querySelector("#clear").click()`);
await until("the whole library again", 10, () => js(library));

// Back must return to the library and never leave the app from inside a book
for (let round = 1; round <= 5; round++) {
  await tap("#grid .card");
  await until(`a book, round ${round}`, 30, () => js(`${onPage("book.html")} && ${count("h1")} === 1`));
  back();
  await until("the library after Back", 30, () => js(`!${onPage("book.html")} && ${library}`));
  if (!inFront()) throw new Error("Back closed the app");
}

await js(`(location.href = "book.html?id=868164")`);
await until("a long book", 30, () => js(has("h1", "ভূপ্রদক্ষিণ")));
await until("its chapters from the server", 60, () => js(`${count(".chapters a")} > 20`));
shot("2-book");
await fits("A book");
await tap(".keep button");
await until("the book on the device", 120, () => js(has(".keep", "এই যন্ত্রে আছে")));
await tap("#main .read");
await until("the text of the book", 60, () => js(`${onPage("read.html")} && ${chapter}?.textContent.length > 20`));
await sleep(3000);
shot("3-reader");
await fits("The reader");
const bar = await js(`document.querySelector("#open-toc").getBoundingClientRect().top * devicePixelRatio`);
if (bar < 60) throw new Error(`The buttons of the reader are under the status bar (${bar}px)`);
await strip("The reader");
await until("no status bar while reading", 10, () => !statusBar());

await tap("#open-toc");
await until("the chapter list", 10, () => js(`document.querySelector("#toc").open`));
await sleep(500);
back();
await until("Back closes only the list", 10, () => js(`${onPage("read.html")} && !document.querySelector("#toc").open`));
await tap("#open-toc");
await tap("#toc button[data-index='4']");
await until("a chapter from the list", 20, () => js(has("#chapter-name", "চতুর্থ পরিচ্ছেদ")));

await js(`document.querySelector("input[name=layout][value=one]").click()`);
await until("page view", 10, () => js(`${chapter}.style.transform.startsWith("translate3d")`));
const before = await js(`${chapter}.style.transform`);
adb("shell", "input", "swipe", "900", "1200", "200", "1200", "150");
await until("a swipe turns the page", 10, () => js(`${chapter}.style.transform !== ${JSON.stringify(before)}`));
await sleep(1500);
shot("4-page");
await js(`document.querySelector("input[name=theme][value=night]").click()`);
await sleep(1500);
shot("5-night");

await tap("#open-marks");
await until("the bookmark box", 10, () => js(`document.querySelector("#marks").open`));
await tap("#mark-form .button");
await until("a bookmark", 10, () => js(`${count("#mark-list li")} === 1`));
await js(`document.querySelector("#marks").close()`);
await sleep(1000);
back();
await until("the book after Back from the reader", 30, () => js(onPage("book.html")));
await until("the status bar again", 10, statusBar);
await until("the chapters again", 30, () => js(`${count(".chapters a")} > 20`));
await ends("a book");
back();
await until("the library after Back", 30, () => js(`!${onPage("book.html")} && ${library}`));
await tap("header.top nav a[href='settings.html']");
await until("settings", 30, () => js(`${onPage("settings.html")} && ${has("#storage", "১টি বই")}`));
await sleep(1000);
shot("6-settings");
await fits("Settings");
await ends("the settings");
shot("6-settings-end");
back();
await until("the library after settings", 30, () => js(`!${onPage("settings.html")} && ${library}`));
back();
await until("Back in the library leaves the app", 15, () => !inFront());
socket.close();

// Offline, after a restart: the place, the book and the theme are all on the device
adb("shell", "svc", "wifi", "disable");
adb("shell", "svc", "data", "disable");
adb("shell", "am", "force-stop", APP);
await sleep(2000);
adb("shell", "am", "start", "-W", "-n", `${APP}/.MainActivity`);
const again = await until("the app process after a restart", 30, running);
adb("forward", "tcp:9223", `localabstract:webview_devtools_remote_${again}`);
const fresh = await until("the page after a restart", 30, async () =>
  (await (await fetch("http://127.0.0.1:9223/json")).json()).find((p) => p.type === "page"));
const second = new WebSocket(fresh.webSocketDebuggerUrl);
await new Promise((resolve, reject) => Object.assign(second, { onopen: resolve, onerror: reject }));
const ask = (expression) =>
  new Promise((resolve) => {
    const mine = ++id;
    second.addEventListener("message", function receive({ data }) {
      const message = JSON.parse(data);
      if (message.id !== mine) return;
      second.removeEventListener("message", receive);
      resolve(message.result?.result?.value);
    });
    second.send(JSON.stringify({ id: mine, method: "Runtime.evaluate", params: { expression, returnByValue: true } }));
  });
await until("the library offers to continue, offline", 60, () => ask(`${library} && ${has("#continue", "ভূপ্রদক্ষিণ")} && document.documentElement.dataset.theme === "night"`));
await ask(`document.querySelector("#continue a").click()`);
await until("the saved place, offline", 60, () => ask(`${chapter}?.textContent.length > 200 && ${has("#chapter-name", "চতুর্থ পরিচ্ছেদ")}`));
await until("the app in front after a restart", 15, inFront);
await sleep(5000); // the emulator paints it late
shot("7-offline");
if (!inFront()) throw new Error("The app went to the background by itself");
second.close();
console.log("Android app works");
process.exit(0);
