//! The reader's own data: places, bookmarks, settings and downloaded books.
use crate::error::AppError;
use rusqlite::{params, Connection, ErrorCode, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

const DATABASE: &str = "bangla-library.sqlite3";

pub struct Library {
    pub dir: PathBuf,
    pub client: reqwest::Client,
    /// The old database could not be read. It was put aside and a new one was started.
    pub damaged: bool,
    db: Mutex<Connection>,
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Place {
    pub book_id: String,
    pub href: Option<String>,
    pub part: f64,
    pub progress: f64,
    pub cfi: Option<String>,
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Mark {
    #[serde(default)]
    pub id: i64,
    pub book_id: String,
    pub href: Option<String>,
    pub part: f64,
    pub progress: Option<f64>,
    pub label: String,
    pub cfi: Option<String>,
    pub created_at: i64,
}

#[derive(Serialize)]
pub struct Downloaded {
    pub id: String,
    pub sha256: String,
    pub size: u64,
    /// The catalog entry from the day of the download
    pub book: Option<Value>,
}

/// Book numbers become file names and addresses, so nothing but digits gets through.
pub fn check_id(id: &str) -> Result<(), AppError> {
    let fine = !id.is_empty() && id.len() <= 12 && id.bytes().all(|b| b.is_ascii_digit());
    fine.then_some(()).ok_or(AppError::BadId)
}

fn has_table(db: &Connection, name: &str) -> rusqlite::Result<bool> {
    db.query_row(
        "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
        [name],
        |row| row.get::<_, i64>(0),
    )
    .map(|count| count > 0)
}

/// Version 0.1 kept a CSS font list and a percentage. The reader now wants a name and pixels.
fn old_settings(db: &Connection) -> rusqlite::Result<Value> {
    let get = |key: &str| {
        db.query_row("SELECT value FROM settings WHERE key = ?1", [key], |row| {
            row.get::<_, String>(0)
        })
        .optional()
    };
    let mut new = json!({});
    if let Some(theme) = get("theme")? {
        new["theme"] = match theme.as_str() {
            "dark" => "night",
            "sepia" => "paper",
            _ => "day",
        }
        .into();
    }
    if let Some(font) = get("reader_font")? {
        if let Some(name) = font.split('\'').nth(1) {
            new["font"] = name.into();
        }
    }
    if let Some(percent) = get("reader_font_size")?.and_then(|size| size.parse::<f64>().ok()) {
        new["size"] = (21.0 * percent / 100.0).clamp(15.0, 36.0).round().into();
    }
    Ok(new)
}

fn upgrade(db: &mut Connection, books: &Path) -> Result<(), AppError> {
    let version: i64 = db.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version >= 2 {
        return Ok(());
    }
    let from_v1 = has_table(db, "reading_progress")?;
    let step = db.transaction()?;
    step.execute_batch(include_str!("sql/v2.sql"))?;
    if from_v1 {
        step.execute_batch(include_str!("sql/from_v1.sql"))?;
        let settings = old_settings(&step)?;
        step.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('reader', ?1)",
            [settings.to_string()],
        )?;
        let here: HashSet<String> = files(books).into_iter().map(|(id, _)| id).collect();
        let mut known = step.prepare("SELECT book_id FROM download")?;
        let gone: Vec<String> = known
            .query_map([], |row| row.get(0))?
            .collect::<rusqlite::Result<Vec<String>>>()?
            .into_iter()
            .filter(|id| !here.contains(id))
            .collect();
        drop(known);
        for id in gone {
            step.execute("DELETE FROM download WHERE book_id = ?1", [id])?;
        }
    }
    step.execute_batch("PRAGMA user_version = 2")?;
    step.commit()?;
    Ok(())
}

fn open_database(dir: &Path) -> Result<Connection, AppError> {
    let path = dir.join(DATABASE);
    let mut db = Connection::open(&path)?;
    db.busy_timeout(std::time::Duration::from_secs(5))?;
    let version: i64 = db.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    let backup = dir.join("bangla-library.v1.bak");
    if version < 2 && has_table(&db, "reading_progress")? && !backup.exists() {
        fs::copy(&path, backup)?;
    }
    upgrade(&mut db, &dir.join("cache").join("epubs"))?;
    Ok(db)
}

/// Book files on the device, found by name.
fn files(folder: &Path) -> Vec<(String, u64)> {
    let Ok(entries) = fs::read_dir(folder) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            let id = path.file_stem()?.to_str()?.to_string();
            let is_book =
                path.extension().is_some_and(|ext| ext == "epub") && check_id(&id).is_ok();
            is_book.then(|| (id, entry.metadata().map_or(0, |m| m.len())))
        })
        .collect()
}

impl Library {
    pub fn open(dir: PathBuf) -> Result<Self, AppError> {
        fs::create_dir_all(dir.join("cache").join("epubs"))?;
        fs::create_dir_all(dir.join("cache").join("details"))?;
        let (db, damaged) = match open_database(&dir) {
            Ok(db) => (db, false),
            // A locked file is healthy: another window of the app has it open
            Err(AppError::Db(error))
                if error.sqlite_error_code() != Some(ErrorCode::DatabaseBusy) =>
            {
                eprintln!("{error}");
                // Never delete it: someone may still get the bookmarks out.
                fs::rename(dir.join(DATABASE), dir.join("bangla-library.damaged"))?;
                (open_database(&dir)?, true)
            }
            Err(error) => return Err(error),
        };
        let client = reqwest::Client::builder()
            .user_agent(concat!("BanglaLibrary/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(std::time::Duration::from_secs(15))
            // Time without any data, not for the whole file: a slow line may take minutes for a large book
            .read_timeout(std::time::Duration::from_secs(30))
            .build()?;
        Ok(Self {
            dir,
            client,
            damaged,
            db: Mutex::new(db),
        })
    }

    fn db(&self) -> MutexGuard<'_, Connection> {
        self.db.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn catalog_file(&self) -> PathBuf {
        self.dir.join("catalog.json")
    }

    pub fn book_file(&self, id: &str) -> Result<PathBuf, AppError> {
        check_id(id)?;
        Ok(self
            .dir
            .join("cache")
            .join("epubs")
            .join(format!("{id}.epub")))
    }

    pub fn details_file(&self, id: &str) -> Result<PathBuf, AppError> {
        check_id(id)?;
        Ok(self
            .dir
            .join("cache")
            .join("details")
            .join(format!("{id}.json")))
    }

    pub fn setting(&self, key: &str) -> Result<Option<String>, AppError> {
        Ok(self
            .db()
            .query_row("SELECT value FROM settings WHERE key = ?1", [key], |row| {
                row.get(0)
            })
            .optional()?)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), AppError> {
        self.db().execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)",
            [key, value],
        )?;
        Ok(())
    }

    pub fn places(&self) -> Result<Vec<Place>, AppError> {
        let db = self.db();
        let mut query = db.prepare(
            "SELECT book_id, href, part, progress, cfi, updated_at FROM place ORDER BY updated_at DESC",
        )?;
        let rows = query.query_map([], |row| {
            Ok(Place {
                book_id: row.get(0)?,
                href: row.get(1)?,
                part: row.get(2)?,
                progress: row.get(3)?,
                cfi: row.get(4)?,
                updated_at: row.get(5)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn save_place(&self, place: &Place) -> Result<(), AppError> {
        check_id(&place.book_id)?;
        self.db().execute(
            "INSERT OR REPLACE INTO place (book_id, href, part, progress, cfi, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                place.book_id,
                place.href,
                place.part,
                place.progress,
                place.cfi,
                place.updated_at
            ],
        )?;
        Ok(())
    }

    pub fn marks(&self) -> Result<Vec<Mark>, AppError> {
        let db = self.db();
        let mut query = db.prepare(
            "SELECT id, book_id, href, part, progress, label, cfi, created_at FROM mark ORDER BY created_at DESC, id DESC",
        )?;
        let rows = query.query_map([], |row| {
            Ok(Mark {
                id: row.get(0)?,
                book_id: row.get(1)?,
                href: row.get(2)?,
                part: row.get(3)?,
                progress: row.get(4)?,
                label: row.get(5)?,
                cfi: row.get(6)?,
                created_at: row.get(7)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// Adds a bookmark when its id is 0, and changes the existing one otherwise.
    pub fn save_mark(&self, mark: &Mark) -> Result<i64, AppError> {
        check_id(&mark.book_id)?;
        let db = self.db();
        db.execute(
            "INSERT OR REPLACE INTO mark (id, book_id, href, part, progress, label, cfi, created_at)
             VALUES (nullif(?1, 0), ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                mark.id,
                mark.book_id,
                mark.href,
                mark.part,
                mark.progress,
                mark.label,
                mark.cfi,
                mark.created_at
            ],
        )?;
        Ok(db.last_insert_rowid())
    }

    pub fn delete_mark(&self, id: i64) -> Result<(), AppError> {
        self.db().execute("DELETE FROM mark WHERE id = ?1", [id])?;
        Ok(())
    }

    pub fn downloads(&self) -> Result<Vec<Downloaded>, AppError> {
        let db = self.db();
        let mut query = db.prepare("SELECT sha256, book FROM download WHERE book_id = ?1")?;
        files(&self.dir.join("cache").join("epubs"))
            .into_iter()
            .map(|(id, size)| {
                let row: Option<(String, Option<String>)> = query
                    .query_row([&id], |row| Ok((row.get(0)?, row.get(1)?)))
                    .optional()?;
                let (sha256, book) = row.unwrap_or_default();
                Ok(Downloaded {
                    id,
                    sha256,
                    size,
                    book: book.and_then(|text| serde_json::from_str(&text).ok()),
                })
            })
            .collect()
    }

    pub fn add_download(&self, id: &str, sha256: &str, book: &Value) -> Result<(), AppError> {
        self.db().execute(
            "INSERT OR REPLACE INTO download (book_id, sha256, book) VALUES (?1, ?2, ?3)",
            params![id, sha256, book.to_string()],
        )?;
        Ok(())
    }

    /// Removes the file. The place and the bookmarks stay.
    pub fn delete_download(&self, id: &str) -> Result<(), AppError> {
        match fs::remove_file(self.book_file(id)?) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => return Err(error.into()),
            _ => {}
        }
        self.db()
            .execute("DELETE FROM download WHERE book_id = ?1", [id])?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("bangla-library-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("cache").join("epubs")).unwrap();
        dir
    }

    fn place(book_id: &str) -> Place {
        Place {
            book_id: book_id.into(),
            href: Some("c1.xhtml".into()),
            part: 0.5,
            progress: 0.25,
            cfi: None,
            updated_at: 7,
        }
    }

    #[test]
    fn version_0_1_loses_nothing() {
        let dir = folder("upgrade");
        Connection::open(dir.join(DATABASE))
            .unwrap()
            .execute_batch(include_str!("../tests/v1.sql"))
            .unwrap();
        // 868164 is on the device. 802393 is only in the old catalog.
        fs::write(dir.join("cache/epubs/868164.epub"), b"book").unwrap();
        fs::write(dir.join("cache/epubs/notes.epub"), b"not a book").unwrap();

        for _ in 0..2 {
            let library = Library::open(dir.clone()).unwrap();
            assert!(!library.damaged);
            let places = library.places().unwrap();
            assert_eq!(places.len(), 2);
            assert_eq!(places[0].book_id, "868164");
            assert_eq!(places[0].progress, 0.425);
            assert_eq!(places[0].updated_at, 1_784_000_000_000);
            assert!(places[0]
                .cfi
                .as_deref()
                .unwrap()
                .starts_with("epubcfi(/6/8[c2_"));
            assert_eq!(places[1].progress, 0.0); // had no percentage
            let marks = library.marks().unwrap();
            assert_eq!(marks.len(), 2);
            assert_eq!(marks[1].label, "ভালো লাইন");
            let downloads = library.downloads().unwrap();
            assert_eq!(downloads.len(), 1);
            assert_eq!(
                downloads[0].book.as_ref().unwrap()["title"],
                "৮০ দিনে ভূপ্রদক্ষিণ"
            );
            let settings: Value =
                serde_json::from_str(&library.setting("reader").unwrap().unwrap()).unwrap();
            assert_eq!(
                settings,
                json!({ "theme": "paper", "font": "Kalpurush", "size": 25.0 })
            );
        }
        assert!(dir.join("bangla-library.v1.bak").exists());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn places_and_bookmarks_work_for_any_book() {
        let dir = folder("fresh");
        let library = Library::open(dir.clone()).unwrap();
        library.save_place(&place("42")).unwrap();
        library
            .save_place(&Place {
                progress: 0.5,
                ..place("42")
            })
            .unwrap();
        assert_eq!(library.places().unwrap()[0].progress, 0.5);
        assert!(library.save_place(&place("../42")).is_err());

        let mut mark = Mark {
            id: 0,
            book_id: "42".into(),
            href: None,
            part: 0.0,
            progress: None,
            label: "one".into(),
            cfi: None,
            created_at: 1,
        };
        mark.id = library.save_mark(&mark).unwrap();
        mark.label = "two".into();
        assert_eq!(library.save_mark(&mark).unwrap(), mark.id);
        assert_eq!(library.marks().unwrap(), [mark]);
        library.delete_mark(library.marks().unwrap()[0].id).unwrap();
        assert!(library.marks().unwrap().is_empty());

        fs::write(library.book_file("42").unwrap(), b"book").unwrap();
        library
            .add_download("42", "abc", &json!({ "id": "42" }))
            .unwrap();
        assert_eq!(library.downloads().unwrap()[0].sha256, "abc");
        library.delete_download("42").unwrap();
        library.delete_download("42").unwrap(); // already gone
        assert!(library.downloads().unwrap().is_empty());
        assert_eq!(library.places().unwrap().len(), 1);
        drop(library); // Windows does not delete an open file
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_damaged_database_is_put_aside() {
        let dir = folder("damaged");
        fs::write(dir.join(DATABASE), "x".repeat(5000)).unwrap();
        let library = Library::open(dir.clone()).unwrap();
        assert!(library.damaged);
        assert!(library.places().unwrap().is_empty());
        assert!(dir.join("bangla-library.damaged").exists());
        drop(library); // Windows does not delete an open file
        fs::remove_dir_all(dir).unwrap();
    }
}
