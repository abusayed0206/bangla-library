// Writes latest.json, which the app reads to find a new version, from the signatures of the packages.
// Usage: node scripts/latest-json.mjs <folder> <tag>. The .sig files are no longer needed afterwards.
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const [folder, tag] = process.argv.slice(2);
const files = readdirSync(folder);
const one = (pattern) => {
  const found = files.filter((file) => pattern.test(file));
  if (found.length !== 1) throw new Error(`${pattern} fits ${found.length} files: ${found}`);
  return found[0];
};
const packages = {
  "windows-x86_64": /x64-setup\.exe\.sig$/,
  "linux-x86_64": /amd64\.AppImage\.sig$/,
  "linux-aarch64": /aarch64\.AppImage\.sig$/,
  "darwin-x86_64": /x64\.app\.tar\.gz\.sig$/,
  "darwin-aarch64": /aarch64\.app\.tar\.gz\.sig$/,
};
const platforms = {};
for (const [platform, pattern] of Object.entries(packages)) {
  const signature = one(pattern);
  const file = signature.slice(0, -".sig".length);
  if (!files.includes(file)) throw new Error(`${file} is missing`);
  platforms[platform] = {
    signature: readFileSync(`${folder}/${signature}`, "utf8").trim(),
    url: `https://github.com/abusayed0206/bangla-library/releases/download/${tag}/${encodeURIComponent(file)}`,
  };
}
const latest = { version: tag.replace(/^v/, ""), pub_date: new Date().toISOString(), platforms };
writeFileSync(`${folder}/latest.json`, JSON.stringify(latest, null, 2));
for (const file of files.filter((name) => name.endsWith(".sig"))) rmSync(`${folder}/${file}`);
console.log(`latest.json: ${latest.version} for ${Object.keys(platforms).join(", ")}`);
