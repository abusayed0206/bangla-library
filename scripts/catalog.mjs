// Gets the current catalog for public/catalog.json, which the app shows before its first sync.
import { writeFileSync } from "node:fs";

const get = async (name) => {
  const response = await fetch(`https://bdlit.sayed.app/catalog/${name}.json?t=${Date.now()}`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.json();
};
const [manifest, index, authors] = await Promise.all(["manifest", "index", "authors"].map(get));
if (index.books.length !== manifest.book_count || index.books.length < 100) throw new Error("the catalog is being updated, try again");
const authorKeys = ["id", "name", "name_en", "birth_year", "death_year"];
const catalog = {
  generated_at: manifest.generated_at,
  books: index.books,
  authors: authors.authors.map((author) => Object.fromEntries(authorKeys.map((key) => [key, author[key] ?? null]))),
};
writeFileSync("public/catalog.json", JSON.stringify(catalog));
console.log(`${catalog.books.length} books, ${catalog.authors.length} authors, ${catalog.generated_at}`);
