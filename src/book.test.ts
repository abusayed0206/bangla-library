import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { type Book, type Author, filterCards, KINDS, megabytes, readingTime, shortTitle, toCards } from "./book.ts";

const books = [
  { id: "1", title: "কপালকুণ্ডলা (বঙ্কিমচন্দ্র চট্টোপাধ্যায়, ১৮৭০)", author: "বঙ্কিমচন্দ্র চট্টোপাধ্যায়", author_id: "Q1", publish_year: "১৮৭০", genres: ["উপন্যাস"], proofread_status: "validated" },
  { id: "2", title: "ডাকঘর", author: "রবীন্দ্রনাথ ঠাকুর", genres: ["নাটক"], cover: [500, 700], proofread_status: "proofread" },
] as Book[];
const cards = toCards(books, [{ id: "Q1", name: "বঙ্কিমচন্দ্র চট্টোপাধ্যায়", name_en: "Bankim Chandra Chatterjee" }]);
const none = { q: "", kind: -1, decade: "", author: "", proofread: "" };
const find = (f: object) => filterCards(cards, { ...none, ...f }).map((c) => c.id);

test("cards", () => {
  assert.deepEqual(cards.map((c) => c.id), ["2", "1"], "books with a cover come first");
  assert.equal(cards[1].title, "কপালকুণ্ডলা");
  assert.equal(shortTitle("নাম"), "নাম");
  assert.equal(readingTime(360), "৫ মিনিট");
  assert.equal(readingTime(22100), "২ ঘণ্টা");
  assert.equal(megabytes(1802631), "১.৭ MB");
});

test("filters", () => {
  assert.deepEqual(find({ q: "BANKIM chatterjee" }), ["1"]);
  assert.deepEqual(find({ q: "ডাক" }), ["2"]);
  assert.deepEqual(find({ q: "নেই" }), []);
  assert.deepEqual(find({ kind: KINDS.findIndex(([n]) => n === "নাটক") }), ["2"]);
  assert.deepEqual(find({ decade: "187" }), ["1"]);
  assert.deepEqual(find({ author: "রবীন্দ্রনাথ ঠাকুর" }), ["2"]);
  assert.deepEqual(find({ proofread: "validated" }), ["1"]);
  assert.deepEqual(find({ only: new Set(["2"]) }), ["2"]);
});

test("the catalog in the app", () => {
  const catalog = JSON.parse(readFileSync("public/catalog.json", "utf8")) as { books: Book[]; authors: Author[] };
  assert.ok(catalog.books.length > 600);
  assert.ok(catalog.books.every((b) => /^\d+$/.test(b.id) && /^[0-9a-f]{64}$/.test(b.sha256) && b.title));
  assert.ok(filterCards(toCards(catalog.books, catalog.authors), { ...none, q: "tagore" }).length > 50);
});
