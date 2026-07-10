use reqwest::Client;
use std::time::Duration;

#[tauri::command]
pub async fn check_internet() -> Result<bool, String> {
    let client = Client::builder()
        .timeout(Duration::from_secs(3))
        .build()
        .map_err(|e| e.to_string())?;

    // We do a HEAD request to the manifest to check for reachability
    let response = client
        .head("https://bdlit.sayed.app/catalog/manifest.json")
        .send()
        .await;

    match response {
        Ok(res) => Ok(res.status().is_success()),
        Err(_) => Ok(false),
    }
}
