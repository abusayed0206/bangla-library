//! New versions of the app, for everyone who did not get it from a store.
use crate::commands::from_store;
use crate::error::AppError;
use crate::net::Progress;
use crate::store::Library;
use serde::Serialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, State};

const LATEST: &str =
    "https://github.com/abusayed0206/bangla-library/releases/latest/download/latest.json";

#[derive(Serialize)]
pub struct NewVersion {
    version: String,
    /// The app can replace itself. Otherwise the page offers the download.
    install: bool,
}

/// Windows, macOS and an AppImage are ours to replace. A deb or rpm belongs to the package manager,
/// and Android asks its owner before every installation.
fn can_install() -> bool {
    cfg!(any(windows, target_os = "macos")) || std::env::var_os("APPIMAGE").is_some()
}

fn numbers(version: &str) -> Option<[u64; 3]> {
    let mut parts = version
        .trim_start_matches('v')
        .split('.')
        .map(|part| part.parse().ok());
    let found = [parts.next()??, parts.next()??, parts.next()??];
    parts.next().is_none().then_some(found)
}

fn is_newer(found: &str, current: &str) -> bool {
    matches!((numbers(found), numbers(current)), (Some(found), Some(current)) if found > current)
}

#[tauri::command]
pub async fn check_update(library: State<'_, Library>) -> Result<Option<NewVersion>, AppError> {
    if from_store() {
        return Ok(None);
    }
    let response = library.client.get(LATEST).send().await?;
    // There is no release yet
    if response.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(None);
    }
    let latest: serde_json::Value =
        serde_json::from_slice(&response.error_for_status()?.bytes().await?)?;
    let version = latest["version"].as_str().unwrap_or_default();
    Ok(
        is_newer(version, env!("CARGO_PKG_VERSION")).then(|| NewVersion {
            version: version.trim_start_matches('v').into(),
            install: can_install(),
        }),
    )
}

/// Downloads the new version, checks its signature, installs it and starts the app again.
#[cfg(desktop)]
#[tauri::command]
pub async fn install_update(app: AppHandle, progress: Channel<Progress>) -> Result<(), AppError> {
    use tauri_plugin_updater::UpdaterExt;
    if from_store() || !can_install() {
        return Err(AppError::Update(
            "this version updates in another way".into(),
        ));
    }
    let fault = |error: tauri_plugin_updater::Error| AppError::Update(error.to_string());
    let Some(update) = app.updater().map_err(fault)?.check().await.map_err(fault)? else {
        return Ok(());
    };
    let mut done = 0;
    update
        .download_and_install(
            |chunk, total| {
                done += chunk as u64;
                let _ = progress.send(Progress {
                    done,
                    total: total.unwrap_or(0),
                });
            },
            || {},
        )
        .await
        .map_err(fault)?;
    app.restart()
}

#[cfg(mobile)]
#[tauri::command]
pub async fn install_update(_app: AppHandle, _progress: Channel<Progress>) -> Result<(), AppError> {
    Err(AppError::Update(
        "Android installs new versions itself".into(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_higher_version_is_new() {
        assert!(is_newer("0.2.1", "0.2.0"));
        assert!(is_newer("v0.10.0", "0.9.9"));
        assert!(!is_newer("0.2.0", "0.2.0"));
        assert!(!is_newer("0.1.9", "0.2.0"));
        assert!(!is_newer("", "0.2.0"));
        assert!(!is_newer("0.3", "0.2.0"));
        assert!(!is_newer("0.3.0-beta", "0.2.0"));
    }
}
