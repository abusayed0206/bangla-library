-- No links to other tables: a place or a bookmark stays even when its book leaves the catalog.
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE place (
    book_id TEXT PRIMARY KEY,
    href TEXT,
    part REAL NOT NULL DEFAULT 0,
    progress REAL NOT NULL DEFAULT 0,
    -- Where version 0.1 was in the book. The reader turns it into href the first time it opens the book.
    cfi TEXT,
    updated_at INTEGER NOT NULL
);
CREATE TABLE mark (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id TEXT NOT NULL,
    href TEXT,
    part REAL NOT NULL DEFAULT 0,
    progress REAL,
    label TEXT NOT NULL DEFAULT '',
    cfi TEXT,
    created_at INTEGER NOT NULL
);
CREATE INDEX mark_book ON mark (book_id);
-- `book` is the catalog entry from the day of the download, for books that leave the catalog.
CREATE TABLE download (book_id TEXT PRIMARY KEY, sha256 TEXT NOT NULL DEFAULT '', book TEXT);
