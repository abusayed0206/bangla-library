mod commands;
mod error;
mod net;
mod store;
mod update;

use std::path::PathBuf;
use store::Library;
use tauri::{AppHandle, Manager, WebviewWindowBuilder};

/// Version 0.1 kept its data here on Windows, and people have their books and bookmarks in it.
#[cfg(windows)]
fn data_folder(app: &AppHandle) -> tauri::Result<PathBuf> {
    Ok(app.path().data_dir()?.join("bangla-library"))
}

#[cfg(not(windows))]
fn data_folder(app: &AppHandle) -> tauri::Result<PathBuf> {
    app.path().app_data_dir()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            app.manage(Library::open(data_folder(app.handle())?)?);
            // "create": false in tauri.conf.json: a page may only ask for data once the library is open
            let window = app.config().app.windows[0].clone();
            WebviewWindowBuilder::from_config(app.handle(), &window)?.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_info,
            commands::get_catalog,
            commands::sync_catalog,
            commands::get_details,
            commands::list_downloads,
            commands::download_book,
            commands::delete_download,
            commands::read_book,
            commands::export_book,
            commands::list_places,
            commands::save_place,
            commands::list_marks,
            commands::save_mark,
            commands::delete_mark,
            commands::get_settings,
            commands::set_settings,
            update::check_update,
            update::install_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
