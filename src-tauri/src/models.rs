use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct Manifest {
    pub schema_version: i32,
    pub generated_at: String,
    pub book_count: i32,
    pub author_count: i32,
    pub category_count: i32,
    pub downloaded_ok: i32,
    pub downloaded_fail: i32,
    pub license: String,
    pub epub_format: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FileInfo {
    pub format: String,
    pub filename: String,
    pub size_bytes: i64,
    pub sha256: String,
    pub download_url: Option<String>,
    pub wsexport_url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Book {
    pub id: String,
    pub title: String,
    pub revid: Option<i64>,
    pub pageid: Option<i64>,
    pub proofread_status: Option<String>,
    pub categories: Option<Vec<String>>,
    pub author_id: Option<String>,
    pub author: Option<String>,
    pub translator: Option<String>,
    pub role: Option<String>,
    pub publish_year: Option<String>,
    pub wikidata_id: Option<String>,
    pub source_url: Option<String>,
    pub size_bytes: Option<i64>,
    pub sha256: Option<String>,
    pub download_url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct IndexJson {
    pub books: Vec<Book>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Author {
    pub id: Option<String>,
    pub name: String,
    pub default_sort: Option<String>,
    pub birth_year: Option<String>,
    pub death_year: Option<String>,
    pub occupations: Option<Vec<String>>,
    pub wikipedia_url: Option<String>,
    pub wikidata_id: Option<String>,
    pub author_page: Option<String>,
    pub photo: Option<String>,
    pub book_ids: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AuthorsJson {
    pub authors: Vec<Author>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Category {
    pub name: String,
    pub book_ids: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CategoriesJson {
    pub categories: Vec<Category>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_deserialize_live_api() {
        let client = reqwest::Client::new();
        let base_url = "https://bdlit.sayed.app/catalog";

        let manifest: Manifest = client
            .get(format!("{}/manifest.json", base_url))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        println!("Manifest OK");

        let index: IndexJson = client
            .get(format!("{}/index.json", base_url))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        println!("Index OK. First book: {:?}", index.books[0]);

        let authors: AuthorsJson = client
            .get(format!("{}/authors.json", base_url))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        println!("Authors OK");

        let categories: CategoriesJson = client
            .get(format!("{}/categories.json", base_url))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        println!("Categories OK");
    }
}
