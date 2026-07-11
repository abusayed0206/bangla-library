use rusqlite::Connection;
use serde::Serialize;
use std::sync::Mutex;
use tauri::State;

#[derive(Serialize)]
pub struct BookListItem {
    pub id: String,
    pub title: String,
    pub author: String,
    pub proofread_status: String,
    pub is_cached: bool,
    pub reading_percent: Option<f64>,
}

#[tauri::command]
pub fn get_books(db_conn: State<'_, Mutex<Connection>>) -> Result<Vec<BookListItem>, String> {
    let conn = db_conn.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT b.id, b.title, b.author, b.proofread_status, 
                CASE WHEN b.cached_epub_path IS NOT NULL THEN 1 ELSE 0 END as is_cached,
                rp.percent
         FROM books b
         LEFT JOIN reading_progress rp ON b.id = rp.book_id
         WHERE b.removed_from_catalog = 0 OR b.removed_from_catalog IS NULL
         ORDER BY rp.updated_at DESC, b.title ASC",
        )
        .map_err(|e| e.to_string())?;

    let book_iter = stmt
        .query_map([], |row| {
            Ok(BookListItem {
                id: row.get(0)?,
                title: row.get(1)?,
                author: row.get(2)?,
                proofread_status: row.get(3)?,
                is_cached: row.get::<_, i32>(4)? == 1,
                reading_percent: row.get(5).unwrap_or(None),
            })
        })
        .map_err(|e| e.to_string())?;

    let mut books = Vec::new();
    for book in book_iter {
        books.push(book.map_err(|e| e.to_string())?);
    }

    Ok(books)
}

#[derive(Serialize)]
pub struct ReadingProgress {
    pub cfi: String,
    pub percent: Option<f64>,
}

#[tauri::command]
pub fn get_reading_progress(
    book_id: String,
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<Option<ReadingProgress>, String> {
    let conn = db_conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT cfi, percent FROM reading_progress WHERE book_id = ?1")
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query([&book_id]).map_err(|e| e.to_string())?;

    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let percent: Option<f64> = row.get(1).unwrap_or(None);
        Ok(Some(ReadingProgress {
            cfi: row.get(0).map_err(|e| e.to_string())?,
            percent,
        }))
    } else {
        Ok(None)
    }
}

#[tauri::command]
pub fn save_reading_progress(
    book_id: String,
    cfi: String,
    percent: Option<f64>,
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<(), String> {
    let conn = db_conn.lock().unwrap();

    let sha256: String = conn
        .query_row(
            "SELECT sha256 FROM books WHERE id = ?1",
            [&book_id],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;

    conn.execute(
        "INSERT INTO reading_progress (book_id, cfi, percent, sha256_at_save, updated_at)
         VALUES (?1, ?2, ?3, ?4, datetime('now'))
         ON CONFLICT(book_id) DO UPDATE SET
         cfi=excluded.cfi, percent=COALESCE(excluded.percent, reading_progress.percent), sha256_at_save=excluded.sha256_at_save, updated_at=datetime('now')",
        rusqlite::params![book_id, cfi, percent, sha256],
    ).map_err(|e| e.to_string())?;

    Ok(())
}

#[derive(Serialize)]
pub struct AuthorItem {
    pub id: String,
    pub name: String,
    pub book_count: i64,
}

#[tauri::command]
pub fn get_authors(db_conn: State<'_, Mutex<Connection>>) -> Result<Vec<AuthorItem>, String> {
    let conn = db_conn.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT a.id, a.name, COUNT(b.id) as book_count
         FROM authors a
         JOIN books b ON a.id = b.author_id
         WHERE b.removed_from_catalog = 0 OR b.removed_from_catalog IS NULL
         GROUP BY a.id, a.name
         ORDER BY a.name ASC",
        )
        .map_err(|e| e.to_string())?;

    let author_iter = stmt
        .query_map([], |row| {
            Ok(AuthorItem {
                id: row.get(0)?,
                name: row.get(1)?,
                book_count: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut authors = Vec::new();
    for author in author_iter {
        authors.push(author.map_err(|e| e.to_string())?);
    }

    Ok(authors)
}

#[derive(Serialize)]
pub struct CategoryItem {
    pub name: String,
    pub book_count: i64,
}

#[tauri::command]
pub fn get_categories(db_conn: State<'_, Mutex<Connection>>) -> Result<Vec<CategoryItem>, String> {
    let conn = db_conn.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT c.name, COUNT(bc.book_id) as book_count
         FROM categories c
         JOIN book_categories bc ON c.name = bc.category_name
         JOIN books b ON bc.book_id = b.id
         WHERE b.removed_from_catalog = 0 OR b.removed_from_catalog IS NULL
         GROUP BY c.name
         ORDER BY c.name ASC",
        )
        .map_err(|e| e.to_string())?;

    let category_iter = stmt
        .query_map([], |row| {
            Ok(CategoryItem {
                name: row.get(0)?,
                book_count: row.get(1)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut categories = Vec::new();
    for category in category_iter {
        categories.push(category.map_err(|e| e.to_string())?);
    }

    Ok(categories)
}

#[tauri::command]
pub fn get_books_by_author(
    author_id: String,
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<Vec<BookListItem>, String> {
    let conn = db_conn.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT b.id, b.title, b.author, b.proofread_status, 
                CASE WHEN b.cached_epub_path IS NOT NULL THEN 1 ELSE 0 END as is_cached,
                rp.percent
         FROM books b
         LEFT JOIN reading_progress rp ON b.id = rp.book_id
         WHERE (b.removed_from_catalog = 0 OR b.removed_from_catalog IS NULL)
           AND b.author_id = ?1
         ORDER BY b.title ASC",
        )
        .map_err(|e| e.to_string())?;

    let book_iter = stmt
        .query_map([&author_id], |row| {
            Ok(BookListItem {
                id: row.get(0)?,
                title: row.get(1)?,
                author: row.get(2)?,
                proofread_status: row.get(3)?,
                is_cached: row.get::<_, i32>(4)? == 1,
                reading_percent: row.get(5).unwrap_or(None),
            })
        })
        .map_err(|e| e.to_string())?;

    let mut books = Vec::new();
    for book in book_iter {
        books.push(book.map_err(|e| e.to_string())?);
    }

    Ok(books)
}

#[tauri::command]
pub fn get_books_by_category(
    category_name: String,
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<Vec<BookListItem>, String> {
    let conn = db_conn.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT b.id, b.title, b.author, b.proofread_status, 
                CASE WHEN b.cached_epub_path IS NOT NULL THEN 1 ELSE 0 END as is_cached,
                rp.percent
         FROM books b
         JOIN book_categories bc ON b.id = bc.book_id
         LEFT JOIN reading_progress rp ON b.id = rp.book_id
         WHERE (b.removed_from_catalog = 0 OR b.removed_from_catalog IS NULL)
           AND bc.category_name = ?1
         ORDER BY b.title ASC",
        )
        .map_err(|e| e.to_string())?;

    let book_iter = stmt
        .query_map([&category_name], |row| {
            Ok(BookListItem {
                id: row.get(0)?,
                title: row.get(1)?,
                author: row.get(2)?,
                proofread_status: row.get(3)?,
                is_cached: row.get::<_, i32>(4)? == 1,
                reading_percent: row.get(5).unwrap_or(None),
            })
        })
        .map_err(|e| e.to_string())?;

    let mut books = Vec::new();
    for book in book_iter {
        books.push(book.map_err(|e| e.to_string())?);
    }

    Ok(books)
}

#[tauri::command]
pub fn search_books(
    query: String,
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<Vec<BookListItem>, String> {
    let conn = db_conn.lock().unwrap();
    let like_query = format!("%{}%", query);

    let mut stmt = conn
        .prepare(
            "SELECT b.id, b.title, b.author, b.proofread_status, 
                CASE WHEN b.cached_epub_path IS NOT NULL THEN 1 ELSE 0 END as is_cached,
                rp.percent
         FROM books b
         LEFT JOIN reading_progress rp ON b.id = rp.book_id
         WHERE (b.removed_from_catalog = 0 OR b.removed_from_catalog IS NULL)
           AND (b.title LIKE ?1 OR b.author LIKE ?1)
         ORDER BY b.title ASC",
        )
        .map_err(|e| e.to_string())?;

    let book_iter = stmt
        .query_map([&like_query], |row| {
            Ok(BookListItem {
                id: row.get(0)?,
                title: row.get(1)?,
                author: row.get(2)?,
                proofread_status: row.get(3)?,
                is_cached: row.get::<_, i32>(4)? == 1,
                reading_percent: row.get(5).unwrap_or(None),
            })
        })
        .map_err(|e| e.to_string())?;

    let mut books = Vec::new();
    for book in book_iter {
        books.push(book.map_err(|e| e.to_string())?);
    }

    Ok(books)
}

#[derive(Serialize)]
pub struct BookmarkItem {
    pub id: i64,
    pub book_id: String,
    pub cfi: String,
    pub label: Option<String>,
    pub created_at: String,
}

#[tauri::command]
pub fn get_bookmarks(
    book_id: String,
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<Vec<BookmarkItem>, String> {
    let conn = db_conn.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT id, book_id, cfi, label, created_at
         FROM bookmarks
         WHERE book_id = ?1
         ORDER BY created_at DESC",
        )
        .map_err(|e| e.to_string())?;

    let bookmark_iter = stmt
        .query_map([&book_id], |row| {
            Ok(BookmarkItem {
                id: row.get(0)?,
                book_id: row.get(1)?,
                cfi: row.get(2)?,
                label: row.get(3)?,
                created_at: row.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut bookmarks = Vec::new();
    for b in bookmark_iter {
        bookmarks.push(b.map_err(|e| e.to_string())?);
    }

    Ok(bookmarks)
}

#[derive(Serialize)]
pub struct GlobalBookmarkItem {
    pub id: i64,
    pub book_id: String,
    pub book_title: String,
    pub cfi: String,
    pub label: Option<String>,
    pub created_at: String,
}

#[tauri::command]
pub fn get_all_bookmarks(
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<Vec<GlobalBookmarkItem>, String> {
    let conn = db_conn.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT bm.id, bm.book_id, b.title, bm.cfi, bm.label, bm.created_at
         FROM bookmarks bm
         JOIN books b ON bm.book_id = b.id
         ORDER BY bm.created_at DESC",
        )
        .map_err(|e| e.to_string())?;

    let bookmark_iter = stmt
        .query_map([], |row| {
            Ok(GlobalBookmarkItem {
                id: row.get(0)?,
                book_id: row.get(1)?,
                book_title: row.get(2)?,
                cfi: row.get(3)?,
                label: row.get(4)?,
                created_at: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut bookmarks = Vec::new();
    for b in bookmark_iter {
        bookmarks.push(b.map_err(|e| e.to_string())?);
    }

    Ok(bookmarks)
}

#[tauri::command]
pub fn add_bookmark(
    book_id: String,
    cfi: String,
    label: Option<String>,
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<(), String> {
    let conn = db_conn.lock().unwrap();
    conn.execute(
        "INSERT INTO bookmarks (book_id, cfi, label, created_at)
         VALUES (?1, ?2, ?3, datetime('now'))",
        rusqlite::params![book_id, cfi, label],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_setting(
    key: String,
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<Option<String>, String> {
    let conn = db_conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT value FROM settings WHERE key = ?1")
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query([&key]).map_err(|e| e.to_string())?;

    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        Ok(Some(row.get(0).map_err(|e| e.to_string())?))
    } else {
        Ok(None)
    }
}

#[tauri::command]
pub fn set_setting(
    key: String,
    value: String,
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<(), String> {
    let conn = db_conn.lock().unwrap();
    conn.execute(
        "INSERT INTO settings (key, value)
         VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        rusqlite::params![key, value],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn clear_cache(db_conn: State<'_, Mutex<Connection>>) -> Result<(), String> {
    let mut cache_dir = dirs::data_dir().ok_or("No data dir")?;
    cache_dir.push("bangla-library");
    cache_dir.push("cache");
    cache_dir.push("epubs");

    if cache_dir.exists() {
        std::fs::remove_dir_all(&cache_dir).map_err(|e| e.to_string())?;
    }

    let conn = db_conn.lock().unwrap();
    conn.execute(
        "UPDATE books SET cached_epub_path = NULL, cached_sha256 = NULL",
        [],
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
pub fn get_cache_size() -> Result<u64, String> {
    let mut cache_dir = dirs::data_dir().ok_or("No data dir")?;
    cache_dir.push("bangla-library");
    cache_dir.push("cache");
    cache_dir.push("epubs");

    if !cache_dir.exists() {
        return Ok(0);
    }

    let mut size = 0;
    for entry in walkdir::WalkDir::new(&cache_dir) {
        if let Ok(entry) = entry {
            if entry.file_type().is_file() {
                size += entry.metadata().map(|m| m.len()).unwrap_or(0);
            }
        }
    }
    Ok(size)
}

#[tauri::command]
pub fn delete_bookmark(id: i64, db_conn: State<'_, Mutex<Connection>>) -> Result<(), String> {
    let conn = db_conn.lock().unwrap();
    conn.execute("DELETE FROM bookmarks WHERE id = ?1", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_missing_books(db_conn: State<'_, Mutex<Connection>>) -> Result<Vec<String>, String> {
    let conn = db_conn.lock().unwrap();
    let mut stmt = conn.prepare("SELECT id FROM books WHERE cached_epub_path IS NULL").map_err(|e| e.to_string())?;
    let ids: Result<Vec<String>, _> = stmt.query_map([], |row| row.get(0))
        .map_err(|e| e.to_string())?
        .collect();
    ids.map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_cached_epub_path(book_id: String, db_conn: State<'_, Mutex<Connection>>) -> Result<String, String> {
    let conn = db_conn.lock().unwrap();
    let row: Result<Option<String>, _> = conn.query_row(
        "SELECT cached_epub_path FROM books WHERE id = ?1",
        [&book_id],
        |row| Ok(row.get(0)?),
    );
    let path_opt = row.map_err(|e| e.to_string())?;
    path_opt.ok_or_else(|| "Book is not cached".to_string())
}
