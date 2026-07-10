use rusqlite::{Connection, Result};
use std::fs;
use std::path::PathBuf;

pub fn get_db_path() -> PathBuf {
    let mut path = dirs::data_dir().expect("Failed to get app data directory");
    path.push("bangla-library");
    fs::create_dir_all(&path).expect("Failed to create app data directory");
    path.push("bangla-library.sqlite3");
    path
}

pub fn init_db() -> Result<Connection> {
    let db_path = get_db_path();
    let conn = Connection::open(db_path)?;

    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS catalog_meta (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            schema_version INTEGER NOT NULL,
            generated_at TEXT NOT NULL,
            book_count INTEGER NOT NULL,
            author_count INTEGER NOT NULL,
            category_count INTEGER NOT NULL,
            last_synced_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS authors (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            default_sort TEXT,
            birth_year TEXT,
            death_year TEXT,
            occupations TEXT,
            wikipedia_url TEXT,
            author_page TEXT,
            photo_path TEXT,
            photo_remote_path TEXT
        );

        CREATE TABLE IF NOT EXISTS categories (
            name TEXT PRIMARY KEY
        );

        CREATE TABLE IF NOT EXISTS books (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            revid INTEGER,
            proofread_status TEXT,
            size_bytes INTEGER,
            sha256 TEXT NOT NULL,
            download_url_template TEXT,
            author_id TEXT REFERENCES authors(id),
            author TEXT,
            translator TEXT,
            publish_year TEXT,
            wikidata_id TEXT,
            source_url TEXT,
            cached_epub_path TEXT,
            cached_sha256 TEXT,
            removed_from_catalog BOOLEAN DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS book_categories (
            book_id TEXT REFERENCES books(id),
            category_name TEXT REFERENCES categories(name),
            PRIMARY KEY (book_id, category_name)
        );

        CREATE TABLE IF NOT EXISTS bookmarks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            book_id TEXT REFERENCES books(id),
            cfi TEXT NOT NULL,
            label TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS reading_progress (
            book_id TEXT PRIMARY KEY REFERENCES books(id),
            cfi TEXT NOT NULL,
            percent REAL,
            sha256_at_save TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        ",
    )?;

    // PRAGMA user_version pattern for future migrations
    let version: i32 = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 0 {
        conn.execute("PRAGMA user_version = 1", [])?;
    }

    Ok(conn)
}
