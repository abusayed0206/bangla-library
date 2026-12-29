//! Everything that goes online: the catalog, the details of a book and the books.
use crate::error::AppError;
use crate::store::Library;
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::Write;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

const SERVER: &str = "https://bdlit.sayed.app";

#[derive(Clone, Serialize)]
pub struct Progress {
    pub done: u64,
    pub total: u64,
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

async fn get_json(library: &Library, path: &str) -> Result<Value, AppError> {
    let bytes = library
        .client
        .get(format!("{SERVER}{path}"))
        .send()
        .await?
        .error_for_status()?
        .bytes()
        .await?;
    Ok(serde_json::from_slice(&bytes)?)
}

fn count(list: &Value) -> usize {
    list.as_array().map_or(0, Vec::len)
}

/// Writes beside the file first, so a crash never leaves half a file.
fn replace(path: &Path, bytes: &[u8]) -> Result<(), AppError> {
    let part = path.with_extension("part");
    fs::write(&part, bytes)?;
    fs::rename(part, path)?;
    Ok(())
}

/// The digits of a date like 2026-12-29T01:45:27Z, for addresses.
fn version_of(generated_at: &str) -> String {
    generated_at.chars().filter(char::is_ascii_digit).collect()
}

/// Gets the catalog when the server has another one than `current`. True: there is a new one.
pub async fn sync(library: &Library, current: &str) -> Result<bool, AppError> {
    // The server's cache keeps a file for a week. An address that is new every ten minutes gets past it.
    let manifest = get_json(
        library,
        &format!("/catalog/manifest.json?t={}", now() / 600),
    )
    .await?;
    let generated_at = manifest["generated_at"].as_str().ok_or(AppError::Catalog)?;
    if generated_at == current {
        return Ok(false);
    }
    let expected = manifest["book_count"].as_u64().unwrap_or(0) as usize;
    let version = version_of(generated_at);
    let mut address = format!("?v={version}");
    for attempt in 0..2 {
        let index = get_json(library, &format!("/catalog/index.json{address}")).await?;
        // A list from the middle of an update does not fit the manifest
        if expected >= 100 && count(&index["books"]) == expected {
            let authors = get_json(library, &format!("/catalog/authors.json{address}")).await?;
            let catalog = json!({
                "generated_at": generated_at,
                "books": index["books"],
                "authors": authors["authors"],
            });
            replace(&library.catalog_file(), catalog.to_string().as_bytes())?;
            return Ok(true);
        }
        if attempt == 0 {
            address = format!("?v={version}&t={}", now());
        }
    }
    Err(AppError::Catalog)
}

/// Chapters and opening lines. Kept on the device after the first time.
pub async fn details(library: &Library, id: &str, sha256: &str) -> Result<Value, AppError> {
    let file = library.details_file(id)?;
    if let Some(kept) = fs::read(&file)
        .ok()
        .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
        .filter(|kept| kept["sha256"] == sha256)
    {
        return Ok(kept);
    }
    let mut details = get_json(library, &format!("/details/{id}.json?v={}", short(sha256))).await?;
    details["sha256"] = sha256.into();
    replace(&file, details.to_string().as_bytes())?;
    Ok(details)
}

/// Goes into an address, so only hexadecimal digits get through.
fn short(sha256: &str) -> String {
    sha256
        .chars()
        .filter(char::is_ascii_hexdigit)
        .take(16)
        .collect()
}

/// Downloads a book and puts it in place only when its checksum is right.
pub async fn download(
    library: &Library,
    book: &Value,
    report: impl Fn(Progress),
) -> Result<(), AppError> {
    let id = book["id"].as_str().ok_or(AppError::BadId)?;
    let sha256 = book["sha256"].as_str().unwrap_or_default();
    let file = library.book_file(id)?;
    let part = file.with_extension("part");
    let mut address = format!("{SERVER}/books/{id}.epub?v={}", short(sha256));
    for attempt in 0..2 {
        let found = save(library, &address, &part, &report).await;
        match found {
            Ok(hash) if hash == sha256 => {
                fs::rename(&part, &file)?;
                return library.add_download(id, sha256, book);
            }
            Ok(_) => {}
            Err(error) => {
                let _ = fs::remove_file(&part);
                return Err(error);
            }
        }
        if attempt == 0 {
            // An old copy may sit in the server's cache under this address
            address = format!("{address}&t={}", now());
        }
    }
    let _ = fs::remove_file(&part);
    Err(AppError::Checksum)
}

async fn save(
    library: &Library,
    address: &str,
    part: &Path,
    report: &impl Fn(Progress),
) -> Result<String, AppError> {
    let mut response = library
        .client
        .get(address)
        .send()
        .await?
        .error_for_status()?;
    let total = response.content_length().unwrap_or(0);
    let mut file = File::create(part)?;
    let mut hash = Sha256::new();
    let (mut done, mut reported) = (0, 0);
    while let Some(chunk) = response.chunk().await? {
        file.write_all(&chunk)?;
        hash.update(&chunk);
        done += chunk.len() as u64;
        // A message for every chunk would keep the page busy
        if done - reported > 64 * 1024 {
            reported = done;
            report(Progress { done, total });
        }
    }
    file.sync_all()?;
    Ok(format!("{:x}", hash.finalize()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn addresses_hold_only_digits() {
        assert_eq!(version_of("2026-12-29T01:45:27Z"), "20261229014527");
        assert_eq!(short("c356ef3da0a42d8905baf5c2"), "c356ef3da0a42d89");
        assert_eq!(short("&x=/../"), "");
    }

    #[test]
    fn a_file_is_replaced_whole() {
        let path = std::env::temp_dir().join(format!("bangla-net-{}.json", std::process::id()));
        replace(&path, b"one").unwrap();
        replace(&path, b"two").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"two");
        assert!(!path.with_extension("part").exists());
        fs::remove_file(path).unwrap();
    }
}
