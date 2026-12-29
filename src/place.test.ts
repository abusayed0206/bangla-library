import assert from "node:assert/strict";
import test from "node:test";
import { chapterOf, locate } from "./place.ts";

const chapters = ["c0_book.xhtml", "c1_one.xhtml", "c2_two.xhtml"].map((href) => ({ href }));
const sizes = [100, 300, 600];

test("a saved chapter wins", () => {
  assert.deepEqual(locate({ href: "c1_one.xhtml", part: 0.4, progress: 0.9 }, chapters, sizes), { index: 1, part: 0.4 });
});

test("a place from version 0.1", () => {
  const cfi = "epubcfi(/6/8[c2_two]!/4/2/6,/1:0,/1:9)";
  assert.equal(chapterOf(cfi), "c2_two.xhtml");
  assert.deepEqual(locate({ part: 0, progress: 0.7, cfi }, chapters, sizes), { index: 2, part: 0.5 });
  // The percentage was missing or belongs to another chapter: the start of the right chapter
  assert.deepEqual(locate({ part: 0, progress: 0, cfi }, chapters, sizes), { index: 2, part: 0 });
});

test("a chapter that is gone", () => {
  assert.deepEqual(locate({ href: "c9.xhtml", part: 0.4, progress: 0.25 }, chapters, sizes), { index: 1, part: 0.5 });
  assert.deepEqual(locate({ href: "c9.xhtml", part: 0, progress: 0 }, chapters, sizes), { index: 0, part: 0 });
  assert.deepEqual(locate({ part: 0, progress: 1 }, chapters, sizes), { index: 2, part: 0.99 });
});
