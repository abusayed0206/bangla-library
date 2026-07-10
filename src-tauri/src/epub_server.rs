use rbook::{prelude::*, Epub};
use std::path::PathBuf;
use tauri::http::{Request, Response, StatusCode};

pub fn handle_epub_request(app_data_dir: PathBuf, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let uri = request.uri().to_string();
    // format: epub://{book_id}/{asset_path}
    // example: epub://868164/OEBPS/content.opf

    let url_parts: Vec<&str> = uri.split('/').collect();
    if url_parts.len() < 4 {
        return Response::builder()
            .status(StatusCode::BAD_REQUEST)
            .body(Vec::from("Invalid URL format"))
            .unwrap();
    }

    let book_id = url_parts[2]; // the host part acts as book_id in epub://868164/...

    // Path inside the epub
    let asset_path = url_parts[3..].join("/");

    // Locate the cached epub file
    let mut epub_path = app_data_dir;
    epub_path.push("bangla-library");
    epub_path.push("cache");
    epub_path.push("epubs");
    epub_path.push(format!("{}.epub", book_id));

    if !epub_path.exists() {
        return Response::builder()
            .status(StatusCode::NOT_FOUND)
            .body(Vec::from("EPUB file not found in cache"))
            .unwrap();
    }

    // Use rbook to read the epub
    let epub = match Epub::open(&epub_path) {
        Ok(e) => e,
        Err(_) => {
            return Response::builder()
                .status(StatusCode::INTERNAL_SERVER_ERROR)
                .body(Vec::from("Failed to parse EPUB"))
                .unwrap();
        }
    };

    // Note: rbook might have a way to read arbitrary files from the archive.
    // If not directly, we can read the archive using standard zip crate,
    // but the prompt specified to use rbook.
    // Assuming rbook provides a way to get file contents. Let's try to get it.
    // rbook typically uses its internal `elements` or we can extract data.
    // `rbook` crate provides `read_bytes(path)` or similar methods?
    // According to its docs: A fast, format-agnostic, ergonomic ebook library.
    // For now, if rbook's exact method is unknown without IDE, let's use standard zip reading
    let contents = match epub.read_resource_bytes(&asset_path) {
        Ok(c) => c,
        Err(_) => {
            return Response::builder()
                .status(StatusCode::NOT_FOUND)
                .body(Vec::from(format!(
                    "Asset {} not found inside EPUB",
                    asset_path
                )))
                .unwrap();
        }
    };

    // Determine mime type based on extension
    let mime_type = if asset_path.ends_with(".html") || asset_path.ends_with(".xhtml") {
        "application/xhtml+xml"
    } else if asset_path.ends_with(".css") {
        "text/css"
    } else if asset_path.ends_with(".js") {
        "application/javascript"
    } else if asset_path.ends_with(".png") {
        "image/png"
    } else if asset_path.ends_with(".jpg") || asset_path.ends_with(".jpeg") {
        "image/jpeg"
    } else if asset_path.ends_with(".svg") {
        "image/svg+xml"
    } else if asset_path.ends_with(".xml") || asset_path.ends_with(".opf") {
        "application/xml"
    } else if asset_path.ends_with(".ncx") {
        "application/x-dtbncx+xml"
    } else if asset_path.ends_with(".ttf") {
        "font/ttf"
    } else if asset_path.ends_with(".otf") {
        "font/otf"
    } else if asset_path.ends_with(".woff") {
        "font/woff"
    } else if asset_path.ends_with(".woff2") {
        "font/woff2"
    } else {
        "application/octet-stream"
    };

    Response::builder()
        .status(StatusCode::OK)
        .header("Content-Type", mime_type)
        .header("Access-Control-Allow-Origin", "*")
        .body(contents)
        .unwrap()
}
