const fs = require('fs');

async function run() {
  const index = await fetch('https://bdlit.sayed.app/catalog/index.json').then(r => r.json());
  const authors = await fetch('https://bdlit.sayed.app/catalog/authors.json').then(r => r.json());
  const categories = await fetch('https://bdlit.sayed.app/catalog/categories.json').then(r => r.json());

  const authorIds = new Set(authors.authors.map(a => a.id || a.name));
  const categoryNames = new Set(categories.categories.map(c => c.name));

  let errors = 0;

  for (const book of index.books) {
    const authorId = book.author_id || book.author || "";
    if (authorId && !authorIds.has(authorId)) {
      console.log(`Book "${book.title}" (${book.id}) has unknown author_id: "${authorId}"`);
      errors++;
    }

    if (book.categories) {
      for (const cat of book.categories) {
        if (!categoryNames.has(cat)) {
          console.log(`Book "${book.title}" (${book.id}) has unknown category: "${cat}"`);
          errors++;
        }
      }
    }
  }

  if (errors === 0) {
    console.log("No foreign key violations found in the API data!");
  }
}

run().catch(console.error);
