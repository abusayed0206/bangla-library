use reqwest::Client;
use rusqlite::Connection;
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};

#[derive(Clone, serde::Serialize)]
pub struct DownloadProgress {
    pub book_id: String,
    pub bytes_downloaded: u64,
    pub total_bytes: u64,
}

#[tauri::command]
pub async fn download_book(
    book_id: String,
    format: String,
    app: AppHandle,
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<(), String> {
    // Get book details from DB
    let (sha256, download_url_template) = {
        let conn = db_conn.lock().unwrap();
        let row: Result<(String, String), _> = conn.query_row(
            "SELECT sha256, download_url_template FROM books WHERE id = ?1",
            [&book_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        );
        row.map_err(|e| e.to_string())?
    };

    let download_url = if format == "epub-3" {
        format!("https://bdlit.sayed.app/books/{}.epub", book_id)
    } else {
        if download_url_template.is_empty() {
            return Err("No download URL available for alternate formats".into());
        }
        download_url_template.replace("{format}", &format)
    };

    let client = Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .user_agent("BanglaLibrary/1.0")
        .build()
        .map_err(|e| e.to_string())?;
    let mut response = client
        .get(&download_url)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !response.status().is_success() {
        return Err(format!("Failed to download: HTTP {}", response.status()));
    }

    let total_bytes = response.content_length().unwrap_or(0);

    let mut cache_dir = dirs::data_dir().ok_or("No data dir")?;
    cache_dir.push("bangla-library");
    cache_dir.push("cache");
    cache_dir.push(if format == "epub-3" {
        "epubs"
    } else {
        "exports"
    });
    fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;

    let temp_path = cache_dir.join(format!("{}.{}.tmp", book_id, format));
    let final_path = cache_dir.join(format!(
        "{}.{}",
        book_id,
        if format == "epub-3" { "epub" } else { &format }
    ));

    let mut file = File::create(&temp_path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut bytes_downloaded = 0;

    while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        hasher.update(&chunk);
        bytes_downloaded += chunk.len() as u64;

        // Emit progress
        let _ = app.emit(
            "download-progress",
            DownloadProgress {
                book_id: book_id.clone(),
                bytes_downloaded,
                total_bytes,
            },
        );
    }

    file.sync_all().map_err(|e| e.to_string())?;
    drop(file); // Ensure file is closed before renaming

    // Verify hash for epub-3
    if format == "epub-3" {
        let computed_hash = hasher
            .finalize()
            .iter()
            .map(|b| format!("{:02x}", b))
            .collect::<String>();
        if computed_hash != sha256 {
            let _ = fs::remove_file(&temp_path);
            return Err(format!("Download failed: File integrity check failed (SHA-256 mismatch). Expected: {}, Got: {}", sha256, computed_hash));
        }
    }

    fs::rename(&temp_path, &final_path).map_err(|e| e.to_string())?;

    // Update DB
    if format == "epub-3" {
        let conn = db_conn.lock().unwrap();
        conn.execute(
            "UPDATE books SET cached_epub_path = ?1, cached_sha256 = ?2 WHERE id = ?3",
            [final_path.to_string_lossy().to_string(), sha256, book_id],
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[tauri::command]
pub async fn export_book(
    book_id: String,
    format: String,
    save_path: String,
    db_conn: State<'_, Mutex<Connection>>,
) -> Result<(), String> {
    // Get book details from DB
    let download_url_template = {
        let conn = db_conn.lock().unwrap();
        let row: Result<String, _> = conn.query_row(
            "SELECT download_url_template FROM books WHERE id = ?1",
            [&book_id],
            |row| Ok(row.get(0)?),
        );
        row.map_err(|e| e.to_string())?
    };

    let download_url = if format == "epub-3" {
        format!("https://bdlit.sayed.app/books/{}.epub", book_id)
    } else {
        if download_url_template.is_empty() {
            return Err("No download URL available for alternate formats".into());
        }
        download_url_template.replace("{format}", &format)
    };

    let client = Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .user_agent("BanglaLibrary/1.0")
        .build()
        .map_err(|e| e.to_string())?;
    let response = client
        .get(&download_url)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !response.status().is_success() {
        return Err(format!("Failed to download: HTTP {}", response.status()));
    }

    let bytes = response.bytes().await.map_err(|e| e.to_string())?;

    let mut file = File::create(PathBuf::from(&save_path)).map_err(|e| e.to_string())?;
    file.write_all(&bytes).map_err(|e| e.to_string())?;

    Ok(())
}
