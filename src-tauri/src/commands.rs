//! What the pages can ask for.
use crate::error::AppError;
use crate::net::{self, Progress};
use crate::store::{Downloaded, Library, Mark, Place};
use serde::Serialize;
use serde_json::Value;
use std::io::Write;
use tauri::ipc::{Channel, Response};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};

#[derive(Serialize)]
pub struct AppInfo {
    version: &'static str,
    store: bool,
    mobile: bool,
    damaged: bool,
}

/// Installed from a store, which also updates it. The Google Play build sets BANGLA_STORE.
pub fn from_store() -> bool {
    option_env!("BANGLA_STORE").is_some()
        || cfg!(windows)
            && std::env::current_exe()
                .is_ok_and(|path| path.components().any(|c| c.as_os_str() == "WindowsApps"))
}

#[tauri::command]
pub fn app_info(library: State<Library>) -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION"),
        store: from_store(),
        mobile: cfg!(mobile),
        damaged: library.damaged,
    }
}

/// The catalog from the last sync. Empty before the first one: the page then uses the one in the app.
#[tauri::command]
pub async fn get_catalog(library: State<'_, Library>) -> Result<Response, AppError> {
    Ok(Response::new(
        std::fs::read(library.catalog_file()).unwrap_or_default(),
    ))
}

#[tauri::command]
pub async fn sync_catalog(library: State<'_, Library>, current: String) -> Result<bool, AppError> {
    net::sync(&library, &current).await
}

#[tauri::command]
pub async fn get_details(
    library: State<'_, Library>,
    id: String,
    sha256: String,
) -> Result<Value, AppError> {
    net::details(&library, &id, &sha256).await
}

#[tauri::command]
pub async fn list_downloads(library: State<'_, Library>) -> Result<Vec<Downloaded>, AppError> {
    library.downloads()
}

#[tauri::command]
pub async fn download_book(
    library: State<'_, Library>,
    book: Value,
    progress: Channel<Progress>,
) -> Result<(), AppError> {
    net::download(&library, &book, |step| {
        let _ = progress.send(step); // the page may be closed by now
    })
    .await
}

#[tauri::command]
pub async fn delete_download(library: State<'_, Library>, id: String) -> Result<(), AppError> {
    library.delete_download(&id)
}

#[tauri::command]
pub async fn read_book(library: State<'_, Library>, id: String) -> Result<Response, AppError> {
    match std::fs::read(library.book_file(&id)?) {
        Ok(bytes) => Ok(Response::new(bytes)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Err(AppError::NotDownloaded),
        Err(error) => Err(error.into()),
    }
}

/// Saves a copy of the book where the reader chooses. False: they closed the dialog.
#[tauri::command]
pub async fn export_book(
    app: AppHandle,
    library: State<'_, Library>,
    id: String,
    name: String,
) -> Result<bool, AppError> {
    let bytes = std::fs::read(library.book_file(&id)?).map_err(|_| AppError::NotDownloaded)?;
    let chosen = app
        .dialog()
        .file()
        .add_filter("EPUB", &["epub"])
        .set_file_name(format!("{name}.epub"))
        .blocking_save_file();
    let Some(path) = chosen else {
        return Ok(false);
    };
    // Android gives an address instead of a path; only the plugin can open that
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    app.fs().open(path, options)?.write_all(&bytes)?;
    Ok(true)
}

#[tauri::command]
pub async fn list_places(library: State<'_, Library>) -> Result<Vec<Place>, AppError> {
    library.places()
}

#[tauri::command]
pub async fn save_place(library: State<'_, Library>, place: Place) -> Result<(), AppError> {
    library.save_place(&place)
}

#[tauri::command]
pub async fn list_marks(library: State<'_, Library>) -> Result<Vec<Mark>, AppError> {
    library.marks()
}

#[tauri::command]
pub async fn save_mark(library: State<'_, Library>, mark: Mark) -> Result<i64, AppError> {
    library.save_mark(&mark)
}

#[tauri::command]
pub async fn delete_mark(library: State<'_, Library>, id: i64) -> Result<(), AppError> {
    library.delete_mark(id)
}

#[tauri::command]
pub async fn get_settings(library: State<'_, Library>) -> Result<Option<String>, AppError> {
    library.setting("reader")
}

#[tauri::command]
pub async fn set_settings(library: State<'_, Library>, value: String) -> Result<(), AppError> {
    library.set_setting("reader", &value)
}
