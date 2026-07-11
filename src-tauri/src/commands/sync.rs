use crate::models::{AuthorsJson, CategoriesJson, IndexJson, Manifest};
use reqwest::Client;
use rusqlite::Connection;
use serde::Serialize;
use std::sync::Mutex;
use std::time::Duration;
use tauri::State;

#[derive(Serialize, Clone)]
pub struct SyncSummary {
    pub books_added_or_updated: i32,
    pub progress_reset_books: Vec<String>,
}

#[tauri::command]
pub async fn sync_catalog(db_conn: State<'_, Mutex<Connection>>) -> Result<SyncSummary, String> {
    let client = Client::builder()
        .timeout(Duration::from_secs(30))
        .user_agent("BanglaLibrary/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let base_url = "https://bdlit.sayed.app/catalog";

    // 1. Fetch manifest
    let manifest: Manifest = client
        .get(format!("{}/manifest.json", base_url))
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;

    // Check local catalog_meta to see if we need to sync
    let needs_sync = {
        let conn = db_conn.lock().unwrap();
        let local_generated_at: Result<String, _> = conn.query_row(
            "SELECT generated_at FROM catalog_meta WHERE id = 1",
            [],
            |row| row.get(0),
        );

        if let Ok(local_at) = local_generated_at {
            if local_at == manifest.generated_at {
                // Already up to date, just update last_synced_at
                conn.execute(
                    "UPDATE catalog_meta SET last_synced_at = datetime('now') WHERE id = 1",
                    [],
                )
                .map_err(|e| e.to_string())?;
                false
            } else {
                true
            }
        } else {
            true // No local meta, need sync
        }
    };

    if !needs_sync {
        return Ok(SyncSummary {
            books_added_or_updated: 0,
            progress_reset_books: vec![],
        });
    }

    if manifest.schema_version > 3 {
        return Err("Catalog schema is newer than supported by this app. Please update.".into());
    }

    // 4. Fetch the rest
    let index: IndexJson = client
        .get(format!("{}/index.json", base_url))
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;

    let authors: AuthorsJson = client
        .get(format!("{}/authors.json", base_url))
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;

    let categories: CategoriesJson = client
        .get(format!("{}/categories.json", base_url))
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;

    let mut conn = db_conn.lock().unwrap();
    // 5. Transaction
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let mut progress_reset = Vec::new();
    let mut books_updated = 0;

    for author in &authors.authors {
        let occupations_json = author
            .occupations
            .as_ref()
            .map(|o| serde_json::to_string(o).unwrap_or_default());
        let default_sort = author.default_sort.clone().unwrap_or_default();
        let birth_year = author.birth_year.clone().unwrap_or_default();
        let death_year = author.death_year.clone().unwrap_or_default();
        let wikipedia_url = author.wikipedia_url.clone().unwrap_or_default();
        let author_page = author.author_page.clone().unwrap_or_default();
        let photo_remote_path = author.photo.clone().unwrap_or_default();
        let author_id = author.id.clone().unwrap_or_else(|| "unknown".to_string());

        tx.execute(
            "INSERT INTO authors (id, name, default_sort, birth_year, death_year, occupations, wikipedia_url, author_page, photo_remote_path)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(id) DO UPDATE SET
             name=excluded.name, default_sort=excluded.default_sort, birth_year=excluded.birth_year,
             death_year=excluded.death_year, occupations=excluded.occupations, wikipedia_url=excluded.wikipedia_url,
             author_page=excluded.author_page, photo_remote_path=excluded.photo_remote_path",
            rusqlite::params![
                author_id, author.name, default_sort, birth_year, death_year,
                occupations_json, wikipedia_url, author_page, photo_remote_path
            ],
        ).map_err(|e| e.to_string())?;
    }

    for category in &categories.categories {
        tx.execute(
            "INSERT OR IGNORE INTO categories (name) VALUES (?1)",
            [&category.name],
        )
        .map_err(|e| e.to_string())?;
    }

    for book in &index.books {
        let sha256 = book.sha256.clone().unwrap_or_default();
        let download_url = book
            .download_url
            .clone()
            .unwrap_or_default()
            .replace("format=epub-3", "format={format}");
        let size_bytes = book.size_bytes.unwrap_or(0);

        // check if exists and sha256 changed
        let old_sha256: Result<String, _> = tx.query_row(
            "SELECT sha256 FROM books WHERE id = ?1",
            [&book.id],
            |row| row.get(0),
        );

        if let Ok(old_hash) = old_sha256 {
            if old_hash != sha256 {
                // Invalidate progress
                tx.execute(
                    "DELETE FROM reading_progress WHERE book_id = ?1",
                    [&book.id],
                )
                .ok(); // ignore if doesn't exist
                progress_reset.push(book.title.clone());

                // Invalidate cached epub path
                tx.execute(
                    "UPDATE books SET cached_epub_path = NULL, cached_sha256 = NULL WHERE id = ?1",
                    [&book.id],
                )
                .ok();
            }
        }

        let _occupations_json = book
            .categories
            .as_ref()
            .map(|c| serde_json::to_string(c).unwrap_or_default());

        let source_url = book.source_url.clone().unwrap_or_else(|| {
            format!(
                "https://bn.wikisource.org/wiki/{}",
                book.title.replace(' ', "_")
            )
        });
        let author = book.author.clone().unwrap_or_default();
        let author_id = book
            .author_id
            .clone()
            .unwrap_or_else(|| "unknown".to_string());
        let translator = book.translator.clone().unwrap_or_default();
        let publish_year = book.publish_year.clone().unwrap_or_default();
        let wikidata_id = book.wikidata_id.clone().unwrap_or_default();
        let revid = book.revid.unwrap_or(0);
        let proofread_status = book.proofread_status.clone().unwrap_or_default();

        tx.execute(
            "INSERT INTO books (id, title, revid, proofread_status, size_bytes, sha256, download_url_template, author_id, author, translator, publish_year, wikidata_id, source_url)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
             ON CONFLICT(id) DO UPDATE SET
             title=excluded.title, revid=excluded.revid, proofread_status=excluded.proofread_status,
             size_bytes=excluded.size_bytes, sha256=excluded.sha256, download_url_template=excluded.download_url_template,
             author_id=excluded.author_id, author=excluded.author, translator=excluded.translator,
             publish_year=excluded.publish_year, wikidata_id=excluded.wikidata_id, source_url=excluded.source_url,
             removed_from_catalog=0",
            rusqlite::params![
                book.id,
                book.title,
                revid,
                proofread_status,
                size_bytes,
                sha256,
                download_url,
                author_id,
                author,
                translator,
                publish_year,
                wikidata_id,
                source_url
            ],
        ).map_err(|e| e.to_string())?;

        books_updated += 1;

        if let Some(cats) = &book.categories {
            for cat in cats {
                tx.execute(
                    "INSERT OR IGNORE INTO book_categories (book_id, category_name) VALUES (?1, ?2)",
                    [&book.id, cat],
                ).map_err(|e| e.to_string())?;
            }
        }
    }

    tx.execute(
        "INSERT INTO catalog_meta (id, schema_version, generated_at, book_count, author_count, category_count, last_synced_at)
         VALUES (1, ?1, ?2, ?3, ?4, ?5, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
         schema_version=excluded.schema_version, generated_at=excluded.generated_at,
         book_count=excluded.book_count, author_count=excluded.author_count,
         category_count=excluded.category_count, last_synced_at=datetime('now')",
        rusqlite::params![
            manifest.schema_version, manifest.generated_at, manifest.book_count,
            manifest.author_count, manifest.category_count
        ],
    ).map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;

    Ok(SyncSummary {
        books_added_or_updated: books_updated,
        progress_reset_books: progress_reset,
    })
}
