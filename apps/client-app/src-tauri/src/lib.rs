// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//! LT4-Docs Client: Tauri-Befehle für den verschlüsselten lokalen Speicher,
//! den Datei-Export und das Öffnen eines Servers im eigenen Fenster.

mod bio;
mod game_query;
mod minecraft;
mod push;
mod stream_http;
mod transfer;
mod updates;
mod vault;

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};
#[cfg(desktop)]
use tauri::{WebviewUrl, WebviewWindowBuilder};
use vault::*;
use zeroize::Zeroize;

/// Minecraft-Server abfragen (Status-Block). Läuft in einem eigenen Thread,
/// damit die Oberfläche beim Warten auf den Server nicht hängt.
#[tauri::command]
async fn minecraft_ping(host: String, port: u16, edition: String) -> Result<minecraft::McRaw, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if edition == "bedrock" {
            minecraft::ping_bedrock(&host, port)
        } else {
            minecraft::ping_java(&host, port)
        }
    })
    .await
    .map_err(|_| "refused".to_string())?
}

/// Andere Spiele abfragen (Status-Block): ein UDP-Paket senden, Antwort lesen.
#[tauri::command]
async fn game_udp(
    host: String,
    port: u16,
    payload: Vec<u8>,
    local_port: u16,
    timeout_ms: Option<u64>,
) -> Result<game_query::UdpReply, String> {
    tauri::async_runtime::spawn_blocking(move || game_query::udp(&host, port, &payload, local_port, timeout_ms))
        .await
        .map_err(|_| "refused".to_string())?
}

/// Andere Spiele abfragen (Status-Block): Terraria-Gruß oder HTTP-Statusseite.
#[tauri::command]
async fn game_tcp(
    host: String,
    port: u16,
    payload: Vec<u8>,
    http: bool,
    timeout_ms: Option<u64>,
) -> Result<game_query::TcpReply, String> {
    tauri::async_runtime::spawn_blocking(move || game_query::tcp(&host, port, &payload, http, timeout_ms))
        .await
        .map_err(|_| "refused".to_string())?
}

/// Stream-Player: fragen, ob ein Kanal live ist und welche Videos er hat.
#[tauri::command]
async fn stream_http(
    url: String,
    method: String,
    headers: std::collections::HashMap<String, String>,
    body: Option<String>,
) -> Result<stream_http::StreamReply, String> {
    tauri::async_runtime::spawn_blocking(move || stream_http::request(&url, &method, headers, body))
        .await
        .map_err(|_| "unavailable".to_string())?
}

/// Push: gekoppelte Server auflisten (ohne Tokens).
#[tauri::command]
fn push_list(app: AppHandle, state: State<push::PushState>) -> Vec<push::PushServerView> {
    push::list(&app, &state)
}

/// Push: App per Kopplungscode mit einem Konto auf einem Server verbinden.
#[tauri::command]
async fn push_pair(app: AppHandle, url: String, code: String, label: String) -> Result<push::PushServerView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<push::PushState>();
        push::pair(&app, &state, &url, &code, &label)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn push_unpair(app: AppHandle, id: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<push::PushState>();
        push::unpair(&app, &state, &id)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn push_set_enabled(app: AppHandle, state: State<push::PushState>, id: String, enabled: bool) -> Result<(), String> {
    push::set_enabled(&app, &state, &id, enabled)
}

/// Push: sofort alle Server abfragen.
#[tauri::command]
async fn push_poll_now(app: AppHandle) -> Result<Vec<push::PushServerView>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<push::PushState>();
        push::poll_all(&app, &state);
        push::list(&app, &state)
    })
    .await
    .map_err(|e| e.to_string())
}

#[derive(Default)]
struct AppState {
    key: Mutex<Option<[u8; 32]>>,
}

fn vault_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(base.join("vault"))
}

fn current_key(state: &State<AppState>) -> Result<[u8; 32], String> {
    state
        .key
        .lock()
        .map_err(|_| "Interner Fehler".to_string())?
        .ok_or_else(|| "Gesperrt".to_string())
}

fn set_key(state: &State<AppState>, key: Option<[u8; 32]>) {
    if let Ok(mut guard) = state.key.lock() {
        if let Some(old) = guard.as_mut() {
            old.zeroize();
        }
        *guard = key;
    }
}

fn status_of(dir: &PathBuf, state: &State<AppState>) -> VaultStatus {
    let unlocked = state.key.lock().map(|k| k.is_some()).unwrap_or(false);
    match read_vault(dir) {
        None => VaultStatus {
            initialized: false,
            unlocked: false,
            kind: KIND_NONE.into(),
            failed: 0,
            wait_seconds: 0,
            unprotected: false,
            bio: false,
        },
        Some(v) => VaultStatus {
            initialized: true,
            unlocked,
            kind: v.lock.kind.clone(),
            failed: v.failed,
            wait_seconds: v.locked_until.saturating_sub(now()),
            unprotected: v.lock.kind == KIND_NONE && !v.keyring,
            bio: v.bio.is_some() && v.lock.kind != KIND_NONE,
        },
    }
}

#[tauri::command]
fn vault_status(app: AppHandle, state: State<AppState>) -> Result<VaultStatus, String> {
    let dir = vault_dir(&app)?;
    Ok(status_of(&dir, &state))
}

#[tauri::command]
fn vault_create(
    app: AppHandle,
    state: State<AppState>,
    kind: String,
    secret: Option<String>,
) -> Result<VaultStatus, String> {
    let dir = vault_dir(&app)?;
    if read_vault(&dir).is_some() {
        return Err("Es gibt schon einen lokalen Speicher.".into());
    }
    let master = random_key();
    let mut v = VaultFile {
        version: 1,
        ..Default::default()
    };
    build_lock(&master, &kind, secret.as_deref().unwrap_or(""), &mut v)?;
    write_vault(&dir, &v)?;
    set_key(&state, Some(master));
    Ok(status_of(&dir, &state))
}

#[tauri::command]
fn vault_unlock(
    app: AppHandle,
    state: State<AppState>,
    secret: Option<String>,
) -> Result<VaultStatus, String> {
    let dir = vault_dir(&app)?;
    let mut v = read_vault(&dir).ok_or_else(|| "Kein lokaler Speicher vorhanden.".to_string())?;
    if v.lock.kind == KIND_NONE {
        let key = open_without_code(&v)?;
        set_key(&state, Some(key));
        return Ok(status_of(&dir, &state));
    }
    let wait = v.locked_until.saturating_sub(now());
    if wait > 0 {
        return Err(format!("Zu viele Fehlversuche. Bitte {} s warten.", wait));
    }
    match unwrap_key(&v.lock, secret.as_deref().unwrap_or("")) {
        Ok(key) => {
            v.failed = 0;
            v.locked_until = 0;
            write_vault(&dir, &v)?;
            set_key(&state, Some(key));
            Ok(status_of(&dir, &state))
        }
        Err(_) => {
            v.failed += 1;
            let w = wait_for(v.failed);
            v.locked_until = if w > 0 { now() + w } else { 0 };
            write_vault(&dir, &v)?;
            if w > 0 {
                Err(format!("Falscher Code. Nächster Versuch in {} s.", w))
            } else {
                Err("Falscher Code.".into())
            }
        }
    }
}

#[tauri::command]
fn vault_lock(app: AppHandle, state: State<AppState>) -> Result<VaultStatus, String> {
    set_key(&state, None);
    let dir = vault_dir(&app)?;
    Ok(status_of(&dir, &state))
}

#[tauri::command]
fn vault_change_lock(
    app: AppHandle,
    state: State<AppState>,
    kind: String,
    secret: Option<String>,
) -> Result<VaultStatus, String> {
    let dir = vault_dir(&app)?;
    let master = current_key(&state)?;
    let mut v = read_vault(&dir).ok_or_else(|| "Kein lokaler Speicher vorhanden.".to_string())?;
    let had_bio = v.bio.is_some();
    build_lock(&master, &kind, secret.as_deref().unwrap_or(""), &mut v)?;
    write_vault(&dir, &v)?;
    if had_bio && v.bio.is_none() {
        bio::forget(&app);
    }
    Ok(status_of(&dir, &state))
}

// ---------- Fingerabdruck / Windows Hello / Touch ID ----------

#[tauri::command]
async fn bio_status(app: AppHandle) -> Result<bio::BioStatus, String> {
    tauri::async_runtime::spawn_blocking(move || bio::status(&app))
        .await
        .map_err(|e| e.to_string())
}

/// Schaltet das Entsperren per Fingerabdruck ein (nur mit Code-Sperre, App muss offen sein).
#[tauri::command]
async fn bio_enable(app: AppHandle) -> Result<VaultStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let dir = vault_dir(&app)?;
        let mut master = current_key(&state)?;
        let mut v = read_vault(&dir).ok_or_else(|| "Kein lokaler Speicher vorhanden.".to_string())?;
        if v.lock.kind == KIND_NONE {
            master.zeroize();
            return Err("Bitte zuerst eine Sperre (Muster, PIN oder Passwort) einrichten.".into());
        }
        let info = bio::enroll(&app, &master);
        master.zeroize();
        v.bio = Some(info?);
        write_vault(&dir, &v)?;
        Ok(status_of(&dir, &state))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn bio_disable(app: AppHandle, state: State<AppState>) -> Result<VaultStatus, String> {
    let dir = vault_dir(&app)?;
    current_key(&state)?;
    let mut v = read_vault(&dir).ok_or_else(|| "Kein lokaler Speicher vorhanden.".to_string())?;
    v.bio = None;
    write_vault(&dir, &v)?;
    bio::forget(&app);
    Ok(status_of(&dir, &state))
}

/// Entsperren per Fingerabdruck. Fehlschläge zählen nicht als Fehlversuche
/// (die Sperre nach zu vielen Versuchen übernimmt das Betriebssystem).
#[tauri::command]
async fn bio_unlock(app: AppHandle) -> Result<VaultStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let dir = vault_dir(&app)?;
        let mut v = read_vault(&dir).ok_or_else(|| "Kein lokaler Speicher vorhanden.".to_string())?;
        let info = v
            .bio
            .clone()
            .ok_or_else(|| "Fingerabdruck ist nicht eingerichtet.".to_string())?;
        let key = bio::unlock(&app, &info)?;
        if v.failed > 0 || v.locked_until > 0 {
            v.failed = 0;
            v.locked_until = 0;
            write_vault(&dir, &v)?;
        }
        set_key(&state, Some(key));
        Ok(status_of(&dir, &state))
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------- Updates ----------

#[tauri::command]
async fn update_check(app: AppHandle) -> Result<updates::UpdateInfo, String> {
    tauri::async_runtime::spawn_blocking(move || updates::check(&app))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn update_install(app: AppHandle) -> Result<(), String> {
    updates::install(app).await
}

/// Öffnet eine https-Adresse im Browser des Systems (z. B. Download einer neuen Version).
#[tauri::command]
fn open_external(app: AppHandle, url: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let parsed: tauri::Url = url.parse().map_err(|_| "Ungültige Adresse".to_string())?;
    if parsed.scheme() != "https" {
        return Err("Nur https-Adressen sind erlaubt.".into());
    }
    app.opener()
        .open_url(parsed.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}

/// Löscht alle lokalen Daten (z. B. Code vergessen). Nicht rückgängig zu machen.
#[tauri::command]
fn vault_reset(app: AppHandle, state: State<AppState>) -> Result<VaultStatus, String> {
    let dir = vault_dir(&app)?;
    set_key(&state, None);
    keyring_delete();
    bio::forget(&app);
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    Ok(status_of(&dir, &state))
}

#[tauri::command]
fn data_read(app: AppHandle, state: State<AppState>, name: String) -> Result<Option<String>, String> {
    let key = current_key(&state)?;
    let path = vault_dir(&app)?.join("data").join(format!("{}.bin", safe_name(&name)?));
    if !path.exists() {
        return Ok(None);
    }
    let blob = fs::read(path).map_err(|e| e.to_string())?;
    let plain = decrypt(&key, &blob)?;
    String::from_utf8(plain).map(Some).map_err(|e| e.to_string())
}

#[tauri::command]
fn data_write(app: AppHandle, state: State<AppState>, name: String, content: String) -> Result<(), String> {
    let key = current_key(&state)?;
    let path = vault_dir(&app)?.join("data").join(format!("{}.bin", safe_name(&name)?));
    atomic_write(&path, &encrypt(&key, content.as_bytes())?)
}

#[tauri::command]
fn data_delete(app: AppHandle, state: State<AppState>, name: String) -> Result<(), String> {
    current_key(&state)?;
    let path = vault_dir(&app)?.join("data").join(format!("{}.bin", safe_name(&name)?));
    if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn file_write(app: AppHandle, state: State<AppState>, id: String, base64: String) -> Result<(), String> {
    let key = current_key(&state)?;
    let bytes = B64.decode(base64).map_err(|e| e.to_string())?;
    let path = vault_dir(&app)?.join("files").join(format!("{}.bin", safe_name(&id)?));
    atomic_write(&path, &encrypt(&key, &bytes)?)
}

#[tauri::command]
fn file_read(app: AppHandle, state: State<AppState>, id: String) -> Result<Option<String>, String> {
    let key = current_key(&state)?;
    let path = vault_dir(&app)?.join("files").join(format!("{}.bin", safe_name(&id)?));
    if !path.exists() {
        return Ok(None);
    }
    let blob = fs::read(path).map_err(|e| e.to_string())?;
    Ok(Some(B64.encode(decrypt(&key, &blob)?)))
}

#[tauri::command]
fn file_delete(app: AppHandle, state: State<AppState>, id: String) -> Result<(), String> {
    current_key(&state)?;
    let path = vault_dir(&app)?.join("files").join(format!("{}.bin", safe_name(&id)?));
    if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Schreibt eine Export-Datei an den im Speichern-Dialog gewählten Ort (unverschlüsselt).
#[tauri::command]
fn export_write(
    app: AppHandle,
    state: State<AppState>,
    path: String,
    base64: String,
) -> Result<(), String> {
    current_key(&state)?;
    let bytes = B64.decode(base64).map_err(|e| e.to_string())?;
    write_user_file(&app, &path, &bytes)
}

/// iPad/iPhone: Der Speichern-Dialog kann dort nur eine fertige Datei weitergeben. Sie entsteht darum
/// zuerst im Dokumente-Ordner der App (für andere Apps unsichtbar), den der Dialog als Quelle nimmt.
#[cfg(target_os = "ios")]
fn share_path(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    let name = std::path::Path::new(name)
        .file_name()
        .ok_or_else(|| "Ungültiger Dateiname".to_string())?;
    let dir = app.path().document_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(name))
}

#[cfg(target_os = "ios")]
#[tauri::command]
fn share_begin(app: AppHandle, state: State<AppState>, name: String) -> Result<String, String> {
    current_key(&state)?;
    Ok(share_path(&app, &name)?.to_string_lossy().into_owned())
}

/// Zwischendatei nach dem Dialog wieder löschen (sie ist unverschlüsselt).
#[cfg(target_os = "ios")]
#[tauri::command]
fn share_end(app: AppHandle, name: String) -> Result<(), String> {
    let path = share_path(&app, &name)?;
    if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Reste löschen, falls die App während des Dialogs beendet wurde.
#[cfg(target_os = "ios")]
fn share_cleanup(app: &AppHandle) {
    let Ok(dir) = app.path().document_dir() else { return };
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        if entry.path().is_file() {
            let _ = fs::remove_file(entry.path());
        }
    }
}

#[cfg(not(target_os = "ios"))]
#[tauri::command]
fn share_begin() -> Result<String, String> {
    Err("Nur auf iPad und iPhone.".into())
}

#[cfg(not(target_os = "ios"))]
#[tauri::command]
fn share_end() {}

fn write_user_file(app: &AppHandle, path: &str, bytes: &[u8]) -> Result<(), String> {
    use std::io::Write;
    let mut file = create_user_file(app, path)?;
    file.write_all(bytes).map_err(|e| e.to_string())
}

fn read_user_file(app: &AppHandle, path: &str) -> Result<Vec<u8>, String> {
    use std::io::Read;
    let mut out = Vec::new();
    open_user_file(app, path)?.read_to_end(&mut out).map_err(|e| e.to_string())?;
    Ok(out)
}

#[cfg(not(target_os = "android"))]
fn create_user_file(_app: &AppHandle, path: &str) -> Result<fs::File, String> {
    fs::File::create(path).map_err(|e| e.to_string())
}

#[cfg(not(target_os = "android"))]
fn open_user_file(_app: &AppHandle, path: &str) -> Result<fs::File, String> {
    fs::File::open(path).map_err(|e| e.to_string())
}

/// Android: Der Speichern-/Öffnen-Dialog liefert Inhalts-Adressen (content://…).
#[cfg(target_os = "android")]
fn create_user_file(app: &AppHandle, path: &str) -> Result<fs::File, String> {
    use tauri_plugin_fs::{FilePath, FsExt, OpenOptions};
    let fp: FilePath = path.parse().map_err(|_| "Ungültiger Pfad".to_string())?;
    let mut opts = OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    app.fs().open(fp, opts).map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
fn open_user_file(app: &AppHandle, path: &str) -> Result<fs::File, String> {
    use tauri_plugin_fs::{FilePath, FsExt, OpenOptions};
    let fp: FilePath = path.parse().map_err(|_| "Ungültiger Pfad".to_string())?;
    let mut opts = OpenOptions::new();
    opts.read(true);
    app.fs().open(fp, opts).map_err(|e| e.to_string())
}

// ---------- Alle App-Daten übertragen (.lt4app) ----------

/// Schreibt alle App-Daten in die gewählte Datei und liest sie zur Kontrolle noch einmal.
#[tauri::command]
async fn transfer_export(
    app: AppHandle,
    path: String,
    password: Option<String>,
    meta: String,
) -> Result<transfer::ExportResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let key = current_key(&app.state::<AppState>())?;
        let dir = vault_dir(&app)?;
        let version = app.package_info().version.to_string();
        let out = std::io::BufWriter::new(create_user_file(&app, &path)?);
        let (mut res, out) = transfer::export(&dir, &key, &version, password.as_deref(), &meta, out)?;
        let file = out.into_inner().map_err(|e| e.to_string())?;
        // Manche Speicherorte auf Android (Cloud) können das nicht; die Kontrolle unten zählt.
        let _ = file.sync_all();
        drop(file);
        if let Ok(file) = open_user_file(&app, &path) {
            transfer::verify(std::io::BufReader::new(file), password.as_deref())
                .map_err(|e| format!("Die Datei wurde nicht richtig gespeichert: {e}"))?;
            res.verified = true;
        }
        Ok(res)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Angaben zu einer Datei; mit Passwort auch, was drin ist. Geht auch vor dem Einrichten der App.
#[tauri::command]
async fn transfer_inspect(
    app: AppHandle,
    path: String,
    password: Option<String>,
) -> Result<transfer::TransferInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let file = open_user_file(&app, &path)?;
        transfer::inspect(std::io::BufReader::new(file), password.as_deref())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Ersetzt alle App-Daten durch den Inhalt der Datei. Die App-Sperre dieses Geräts bleibt.
#[tauri::command]
async fn transfer_import(app: AppHandle, path: String, password: Option<String>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let key = current_key(&app.state::<AppState>())?;
        let file = open_user_file(&app, &path)?;
        transfer::import(&vault_dir(&app)?, &key, std::io::BufReader::new(file), password.as_deref())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Liest eine vom Nutzer gewählte Datei (z. B. .lt4docs zum Einlesen).
#[tauri::command]
fn import_read(app: AppHandle, state: State<AppState>, path: String) -> Result<String, String> {
    current_key(&state)?;
    let bytes = read_user_file(&app, &path)?;
    Ok(B64.encode(bytes))
}

#[cfg(desktop)]
#[tauri::command]
fn print_page(window: tauri::WebviewWindow) -> Result<(), String> {
    // Öffnet den Druckdialog des Systems (dort "Als PDF speichern" wählen).
    window.print().map_err(|e| e.to_string())
}

#[cfg(mobile)]
#[tauri::command]
fn print_page() -> Result<(), String> {
    Err("PDF-Export gibt es auf Handy und Tablet noch nicht. Bitte Word nutzen.".into())
}

/// Android, iOS: Server im Browser öffnen (eigene Fenster gibt es dort nicht).
#[cfg(mobile)]
#[tauri::command]
async fn open_server_window(app: AppHandle, url: String, title: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let _ = title;
    let parsed: tauri::Url = url.parse().map_err(|_| "Ungültige Adresse".to_string())?;
    if parsed.scheme() != "https" && parsed.scheme() != "http" {
        return Err("Nur http(s)-Adressen sind erlaubt.".into());
    }
    app.opener()
        .open_url(parsed.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}

/// Öffnet einen LT4-Server in einem eigenen Fenster. Fremde Seiten bekommen
/// keinen Zugriff auf die Befehle oben (Rechte gelten nur für das Hauptfenster).
#[cfg(desktop)]
#[tauri::command]
async fn open_server_window(app: AppHandle, url: String, title: String) -> Result<(), String> {
    let parsed: tauri::Url = url.parse().map_err(|_| "Ungültige Adresse".to_string())?;
    if parsed.scheme() != "https" && parsed.scheme() != "http" {
        return Err("Nur http(s)-Adressen sind erlaubt.".into());
    }
    let host = parsed.host_str().unwrap_or("server");
    let label: String = format!("server-{}", host)
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' { c } else { '-' })
        .collect();
    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }
    WebviewWindowBuilder::new(&app, label, WebviewUrl::External(parsed))
        .title(format!("LT4-Docs – {}", title))
        .inner_size(1280.0, 860.0)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init());
    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_fs::init());
    #[cfg(any(target_os = "android", target_os = "ios", target_os = "macos"))]
    let builder = builder.plugin(tauri_plugin_biometric::init());
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    builder
        .manage(AppState::default())
        .manage(push::PushState::default())
        .setup(|app| {
            // Wurde ein Einlesen unterbrochen (App beendet), jetzt fertigstellen oder aufräumen.
            if let Err(e) = vault_dir(app.handle()).and_then(|dir| transfer::recover(&dir)) {
                eprintln!("Einlesen nicht abgeschlossen: {e}");
            }
            #[cfg(target_os = "ios")]
            share_cleanup(app.handle());
            push::start(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            stream_http,
            vault_status,
            vault_create,
            vault_unlock,
            vault_lock,
            vault_change_lock,
            vault_reset,
            data_read,
            data_write,
            data_delete,
            file_write,
            file_read,
            file_delete,
            print_page,
            export_write,
            import_read,
            share_begin,
            share_end,
            transfer_export,
            transfer_inspect,
            transfer_import,
            open_server_window,
            minecraft_ping,
            game_udp,
            game_tcp,
            push_list,
            push_pair,
            push_unpair,
            push_set_enabled,
            push_poll_now,
            bio_status,
            bio_enable,
            bio_disable,
            bio_unlock,
            update_check,
            update_install,
            open_external
        ])
        .run(tauri::generate_context!())
        .expect("LT4-Docs konnte nicht gestartet werden");
}
