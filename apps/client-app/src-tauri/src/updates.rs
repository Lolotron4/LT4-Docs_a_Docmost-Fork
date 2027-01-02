// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//! Automatische Updates über GitHub Releases.
//!
//! Der Workflow "LT4 Client-App" legt neben die Installer eine `latest.json`
//! (Format des Tauri-Updaters, plus eigener Abschnitt `lt4` mit APK- und
//! Release-Adressen). Windows, macOS und das Linux-AppImage installieren neue
//! Versionen selbst (signiert, geprüft mit dem öffentlichen Schlüssel aus
//! tauri.conf.json). Android und das .deb-Paket bekommen einen Download-Link,
//! auf dem iPad kommen Updates über AltStore (altstore.json im selben Release).

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Duration;
use tauri::AppHandle;

pub const DEFAULT_ENDPOINT: &str =
    "https://github.com/Lolotron4/LT4-Docs_a_Docmost-Fork/releases/download/client-latest/latest.json";
const DEFAULT_RELEASE_PAGE: &str =
    "https://github.com/Lolotron4/LT4-Docs_a_Docmost-Fork/releases/tag/client-latest";

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct Lt4Extra {
    android: Option<String>,
    linux_deb: Option<String>,
    release: Option<String>,
    channel: Option<String>,
}

#[derive(Deserialize)]
struct Manifest {
    version: String,
    notes: Option<String>,
    pub_date: Option<String>,
    #[serde(default)]
    platforms: HashMap<String, serde_json::Value>,
    #[serde(default)]
    lt4: Option<Lt4Extra>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current: String,
    pub latest: Option<String>,
    pub available: bool,
    pub notes: Option<String>,
    pub date: Option<String>,
    /// Die App kann die neue Version selbst installieren.
    pub can_install: bool,
    /// Sonst: hier herunterladen (APK, .deb oder Release-Seite).
    pub download_url: Option<String>,
    pub channel: String,
}

/// Zerlegt "1.2.3" (auch "v1.2.3", "1.2.3-beta") in Zahlen.
pub fn parse_version(v: &str) -> Option<(u64, u64, u64)> {
    let v = v.trim().trim_start_matches('v');
    let core = v.split(['-', '+']).next()?;
    let mut it = core.split('.').map(|p| p.parse::<u64>().ok());
    Some((it.next()??, it.next().unwrap_or(Some(0))?, it.next().unwrap_or(Some(0))?))
}

pub fn is_newer(latest: &str, current: &str) -> bool {
    match (parse_version(latest), parse_version(current)) {
        (Some(a), Some(b)) => a > b,
        _ => false,
    }
}

/// Adresse der latest.json: aus tauri.conf.json (plugins.updater.endpoints),
/// sonst die Standard-Adresse. Test-Builds zeigen auf ihr eigenes Release.
pub fn endpoint(app: &AppHandle) -> String {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|u| u.get("endpoints"))
        .and_then(|e| e.get(0))
        .and_then(|e| e.as_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| DEFAULT_ENDPOINT.to_string())
}

fn updater_configured(app: &AppHandle) -> bool {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|u| u.get("pubkey"))
        .and_then(|p| p.as_str())
        .map(|p| !p.trim().is_empty())
        .unwrap_or(false)
}

fn platform_key() -> String {
    let os = match std::env::consts::OS {
        "macos" => "darwin",
        o => o,
    };
    format!("{}-{}", os, std::env::consts::ARCH)
}

/// Kann diese Installation sich selbst aktualisieren?
fn self_updating() -> bool {
    if cfg!(any(target_os = "android", target_os = "ios")) {
        return false;
    }
    if cfg!(target_os = "linux") {
        // Nur das AppImage, nicht das .deb-Paket.
        return std::env::var_os("APPIMAGE").is_some();
    }
    true
}

fn fetch(url: &str) -> Result<Manifest, String> {
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(20))
        .redirects(5)
        .build();
    let resp = agent
        .get(url)
        .set("User-Agent", "LT4-Docs-Client")
        .set("Accept", "application/json")
        .call()
        .map_err(|e| match e {
            ureq::Error::Status(404, _) => "Für diese Version gibt es noch keine Update-Informationen.".to_string(),
            ureq::Error::Status(code, _) => format!("Update-Server antwortet mit Fehler {}.", code),
            ureq::Error::Transport(_) => "Keine Verbindung zum Update-Server (GitHub).".to_string(),
        })?;
    resp.into_json::<Manifest>().map_err(|_| "Update-Informationen unlesbar.".to_string())
}

pub fn check(app: &AppHandle) -> Result<UpdateInfo, String> {
    let current = app.package_info().version.to_string();
    let m = fetch(&endpoint(app))?;
    let extra = m.lt4.unwrap_or_default();
    let available = is_newer(&m.version, &current);
    let has_platform = m.platforms.contains_key(&platform_key());
    let can_install = available && has_platform && self_updating() && updater_configured(app);
    let release = extra.release.clone().unwrap_or_else(|| DEFAULT_RELEASE_PAGE.to_string());
    let download_url = if cfg!(target_os = "android") {
        extra.android.clone().or(Some(release))
    } else if cfg!(target_os = "linux") && !self_updating() {
        extra.linux_deb.clone().or(Some(release))
    } else {
        Some(release)
    };
    Ok(UpdateInfo {
        current,
        latest: Some(m.version),
        available,
        notes: m.notes,
        date: m.pub_date,
        can_install,
        download_url,
        channel: extra.channel.unwrap_or_else(|| "latest".into()),
    })
}

#[cfg(desktop)]
pub async fn install(app: AppHandle) -> Result<(), String> {
    use tauri::Emitter;
    use tauri_plugin_updater::UpdaterExt;
    if !self_updating() {
        return Err("Diese Installation aktualisiert sich nicht selbst. Bitte die neue Datei herunterladen.".into());
    }
    let update = app
        .updater()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Keine neuere Version gefunden.".to_string())?;
    let handle = app.clone();
    let mut done: u64 = 0;
    update
        .download_and_install(
            move |chunk, total| {
                done += chunk as u64;
                let _ = handle.emit("lt4-update-progress", (done, total));
            },
            || {},
        )
        .await
        .map_err(|e| e.to_string())?;
    // Windows beendet die App beim Installieren selbst; sonst hier neu starten.
    app.restart();
}

#[cfg(mobile)]
pub async fn install(_app: AppHandle) -> Result<(), String> {
    Err("Auf diesem Gerät installiert sich die App nicht selbst neu.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions() {
        assert_eq!(parse_version("0.22.0"), Some((0, 22, 0)));
        assert_eq!(parse_version("v1.2"), Some((1, 2, 0)));
        assert_eq!(parse_version("1.2.3-beta"), Some((1, 2, 3)));
        assert!(is_newer("0.22.1", "0.22.0"));
        assert!(is_newer("0.23.0", "0.22.9"));
        assert!(is_newer("1.0.0", "0.99.99"));
        assert!(!is_newer("0.22.0", "0.22.0"));
        assert!(!is_newer("0.21.9", "0.22.0"));
        assert!(!is_newer("kaputt", "0.22.0"));
    }

    #[test]
    fn manifest_with_extra() {
        let raw = r#"{"version":"0.22.1","notes":"x","pub_date":"2026-12-15T00:00:00Z",
          "platforms":{"windows-x86_64":{"signature":"s","url":"u"}},
          "lt4":{"android":"https://example/a.apk","release":"https://example/r","channel":"latest"}}"#;
        let m: Manifest = serde_json::from_str(raw).unwrap();
        assert_eq!(m.version, "0.22.1");
        assert!(m.platforms.contains_key("windows-x86_64"));
        assert_eq!(m.lt4.unwrap().android.as_deref(), Some("https://example/a.apk"));
    }
}
