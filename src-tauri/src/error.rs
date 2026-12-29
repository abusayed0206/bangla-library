use serde::{Serialize, Serializer};

/// The page gets only a short code and shows its own Bangla text for it.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("database error: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("network error: {0}")]
    Network(#[from] reqwest::Error),
    #[error("the file does not match its checksum")]
    Checksum,
    #[error("the catalog from the server is incomplete")]
    Catalog,
    #[error("this book is not on the device")]
    NotDownloaded,
    #[error("not a book number")]
    BadId,
    #[error("data error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("file error: {0}")]
    Io(#[from] std::io::Error),
    #[error("update error: {0}")]
    Update(String),
    #[error("system error: {0}")]
    Tauri(#[from] tauri::Error),
}

impl AppError {
    fn code(&self) -> &'static str {
        match self {
            Self::Network(_) => "network",
            Self::Checksum | Self::Catalog => "checksum",
            Self::NotDownloaded => "not_downloaded",
            Self::Io(_) => "file",
            Self::Update(_) => "update",
            _ => "other",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        eprintln!("{self}");
        serializer.serialize_str(self.code())
    }
}
