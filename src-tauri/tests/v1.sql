-- The database of version 0.1.0, with a few rows. store.rs tests the upgrade with it.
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
PRAGMA user_version = 1;
INSERT INTO authors (id, name) VALUES ('Q33977', 'জুল ভার্ন');
INSERT INTO books (id, title, sha256, author_id, author, publish_year, size_bytes) VALUES
    ('868164', '৮০ দিনে ভূপ্রদক্ষিণ', 'aa', 'Q33977', 'জুল ভার্ন', '১৯১৩', 1802631),
    ('802393', 'চেনা দায়', 'bb', NULL, NULL, NULL, NULL);
INSERT INTO reading_progress VALUES
    ('868164', 'epubcfi(/6/8[c2_80_dine_bhupradaksina_prathama_khanda_dbitiya_pariccheda]!/4/2/6,/1:0,/1:9)', 42.5, 'aa', '2026-07-14 03:33:20'),
    ('802393', 'epubcfi(/6/6[c1_cena_daya_sucana]!/4/2)', NULL, 'bb', '2026-07-13T03:33:20+00:00');
INSERT INTO bookmarks (book_id, cfi, label, created_at) VALUES
    ('868164', 'epubcfi(/6/6[c1_x]!/4/2)', 'ভালো লাইন', '2026-07-12 10:00:00'),
    ('802393', 'epubcfi(/6/6[c1_cena_daya_sucana]!/4/8)', NULL, '2026-07-13 10:00:00');
INSERT INTO settings VALUES ('theme', 'sepia'), ('reader_font', '''Kalpurush'', sans-serif'), ('reader_font_size', '120');
