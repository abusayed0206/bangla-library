pub mod commands;
pub mod db;
pub mod epub_server;
pub mod models;

use std::sync::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let db_conn = db::init_db().expect("Failed to initialize database");

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Mutex::new(db_conn))
        .plugin(tauri_plugin_opener::init())
        .register_uri_scheme_protocol("epub", |app, request| {
            let app_data_dir = app.app_handle().path().app_data_dir().unwrap_or_default();
            epub_server::handle_epub_request(app_data_dir, request)
        })
        .invoke_handler(tauri::generate_handler![
            commands::network::check_internet,
            commands::sync::sync_catalog,
            commands::db::get_books,
            commands::db::get_authors,
            commands::db::get_categories,
            commands::db::get_books_by_author,
            commands::db::get_books_by_category,
            commands::db::search_books,
            commands::db::get_reading_progress,
            commands::db::save_reading_progress,
            commands::db::get_bookmarks,
            commands::db::get_all_bookmarks,
            commands::db::add_bookmark,
            commands::db::delete_bookmark,
            commands::db::get_setting,
            commands::db::set_setting,
            commands::db::clear_cache,
            commands::db::get_cache_size,
            commands::db::get_missing_books,
            commands::db::get_cached_epub_path,
            commands::download::download_book,
            commands::download::export_book,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
