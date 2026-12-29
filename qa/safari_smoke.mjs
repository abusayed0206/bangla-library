// Runs the pages in Safari, which has the same engine as the Mac app. The app itself has no WebDriver on a Mac.
// The Rust side is the stand-in from src/dev.ts, so this tests the reader and not the downloads.
// Usage: node qa/safari_smoke.mjs <screenshot prefix>
import { execFileSync, spawn } from "node:child_process";
import { checkApp } from "./checks.mjs";

const [prefix] = process.argv.slice(2);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function call(method, path, body) {
  const response = await fetch(`http://127.0.0.1:4445${path}`, {
    method,
    body: body && JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
  const { value } = await response.json();
  if (!response.ok) throw new Error(`${path}: ${JSON.stringify(value)}`);
  return value;
}

const pages = spawn("npx", ["vite", "--host", "127.0.0.1"], { stdio: "inherit" });
const driver = spawn("safaridriver", ["-p", "4445"], { stdio: "inherit" });
let failed = true;
try {
  await sleep(5000);
  const { sessionId } = await call("POST", "/session", { capabilities: { alwaysMatch: { browserName: "safari" } } });
  const session = `/session/${sessionId}`;
  await call("POST", `${session}/window/rect`, { x: 0, y: 0, width: 1200, height: 800 });
  await call("POST", `${session}/url`, { url: "http://127.0.0.1:1420/index.html" });
  await checkApp({
    js: (expression) => call("POST", `${session}/execute/sync`, { script: `return (${expression})`, args: [] }),
    // The whole screen: the pictures from Safari itself are empty on GitHub's Macs
    shot: async (name) => {
      await sleep(1500);
      execFileSync("screencapture", ["-x", `${prefix}-${name}.png`]);
    },
  });
  await call("DELETE", session);
  console.log("The pages work in Safari");
  failed = false;
} finally {
  pages.kill();
  driver.kill();
  if (failed) process.exitCode = 1;
}
process.exit();
