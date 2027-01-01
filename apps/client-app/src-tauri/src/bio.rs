// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//! Entsperren per Fingerabdruck, Windows Hello oder Touch ID.
//!
//! Der Code (PIN, Passwort, Muster) bleibt immer gültig. Zusätzlich wird der
//! Hauptschlüssel des Tresors ein zweites Mal verpackt, und zwar so, dass nur das
//! Betriebssystem nach erfolgreicher Prüfung an ihn herankommt:
//!
//! - **Windows Hello**: Windows legt einen Schlüssel im TPM an
//!   (`KeyCredentialManager`). Die App lässt damit eine zufällige Nachricht
//!   signieren; die (immer gleiche) RSA-Signatur ergibt per SHA-256 den Schlüssel,
//!   der den Hauptschlüssel verpackt. Ohne Gesicht/Finger/Windows-Hello-PIN gibt es
//!   keine Signatur und damit keinen Schlüssel.
//! - **Android**: AES-Schlüssel im Android-Keystore, der nur nach starker
//!   biometrischer Prüfung benutzt werden kann (tauri-plugin-biometric).
//!   Neue Fingerabdrücke im System machen ihn ungültig -> wieder mit Code entsperren.
//! - **macOS, iPad, iPhone**: Abfrage per Touch ID oder Face ID, danach liegt der Schlüssel im Schlüsselbund.
//! - **Linux**: nicht unterstützt.

use crate::vault::BioInfo;
use serde::Serialize;
use tauri::AppHandle;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BioStatus {
    /// Dieses Betriebssystem kann es grundsätzlich.
    pub supported: bool,
    /// Gerade nutzbar (Hardware vorhanden und eingerichtet).
    pub available: bool,
    /// "windows-hello", "fingerprint", "face", "touch-id" oder "none"
    pub kind: String,
    /// Warum es gerade nicht geht (für die Einstellungen).
    pub reason: Option<String>,
}

#[allow(dead_code)]
pub const REASON: &str = "LT4-Docs entsperren";

// ---------------------------------------------------------------- Windows

#[cfg(target_os = "windows")]
mod imp {
    use super::*;
    use crate::vault::{decrypt, encrypt};
    use base64::{engine::general_purpose::STANDARD as B64, Engine};
    use rand::RngCore;
    use sha2::{Digest, Sha256};
    use windows::core::{Array, HSTRING};
    use windows::Security::Credentials::{
        KeyCredentialCreationOption, KeyCredentialManager, KeyCredentialStatus,
    };
    use windows::Security::Cryptography::CryptographicBuffer;
    use zeroize::Zeroize;

    const CREDENTIAL: &str = "LT4-Docs Tresor";

    pub fn status(_app: &AppHandle) -> BioStatus {
        let ok = KeyCredentialManager::IsSupportedAsync()
            .and_then(|op| op.join())
            .unwrap_or(false);
        BioStatus {
            supported: true,
            available: ok,
            kind: "windows-hello".into(),
            reason: if ok {
                None
            } else {
                Some("Windows Hello ist auf diesem Gerät nicht eingerichtet (Einstellungen › Konten › Anmeldeoptionen).".into())
            },
        }
    }

    /// Das Windows-Hello-Fenster öffnet sich bei Desktop-Apps manchmal hinter dem
    /// App-Fenster. Darum kurz danach suchen und nach vorne holen.
    fn focus_prompt() {
        std::thread::spawn(|| {
            use windows::Win32::UI::WindowsAndMessaging::{FindWindowW, SetForegroundWindow};
            for _ in 0..40 {
                std::thread::sleep(std::time::Duration::from_millis(100));
                let hwnd = unsafe {
                    FindWindowW(&HSTRING::from("Credential Dialog Xaml Host"), None)
                };
                if let Ok(h) = hwnd {
                    if !h.is_invalid() {
                        unsafe {
                            let _ = SetForegroundWindow(h);
                        }
                        break;
                    }
                }
            }
        });
    }

    fn sign(challenge: &[u8], create: bool) -> Result<Vec<u8>, String> {
        let name = HSTRING::from(CREDENTIAL);
        focus_prompt();
        let res = if create {
            KeyCredentialManager::RequestCreateAsync(&name, KeyCredentialCreationOption::ReplaceExisting)
        } else {
            KeyCredentialManager::OpenAsync(&name)
        }
        .and_then(|op| op.join())
        .map_err(|e| e.message().to_string())?;
        match res.Status().map_err(|e| e.message().to_string())? {
            KeyCredentialStatus::Success => {}
            KeyCredentialStatus::UserCanceled => return Err("Abgebrochen.".into()),
            KeyCredentialStatus::NotFound => {
                return Err("Windows-Hello-Schlüssel nicht gefunden. Bitte mit Code entsperren und Windows Hello neu einschalten.".into())
            }
            _ => return Err("Windows Hello ist gerade nicht verfügbar.".into()),
        }
        let cred = res.Credential().map_err(|e| e.message().to_string())?;
        let buf = CryptographicBuffer::CreateFromByteArray(challenge).map_err(|e| e.message().to_string())?;
        if !create {
            focus_prompt();
        }
        let signed = cred
            .RequestSignAsync(&buf)
            .and_then(|op| op.join())
            .map_err(|e| e.message().to_string())?;
        match signed.Status().map_err(|e| e.message().to_string())? {
            KeyCredentialStatus::Success => {}
            KeyCredentialStatus::UserCanceled => return Err("Abgebrochen.".into()),
            _ => return Err("Windows Hello hat die Anmeldung abgelehnt.".into()),
        }
        let sig = signed.Result().map_err(|e| e.message().to_string())?;
        let mut out = Array::<u8>::new();
        CryptographicBuffer::CopyToByteArray(&sig, &mut out).map_err(|e| e.message().to_string())?;
        Ok(out.to_vec())
    }

    fn kek(sig: &mut Vec<u8>) -> [u8; 32] {
        let mut h = Sha256::new();
        h.update(b"lt4docs-windows-hello-v1");
        h.update(&sig[..]);
        sig.zeroize();
        h.finalize().into()
    }

    pub fn enroll(_app: &AppHandle, master: &[u8; 32]) -> Result<BioInfo, String> {
        let mut challenge = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut challenge);
        // RSA-Signaturen (PKCS#1 v1.5) von Windows Hello sind für dieselbe Nachricht
        // immer gleich, darum lässt sich der Schlüssel später wieder herstellen.
        let mut sig = sign(&challenge, true)?;
        let mut key = kek(&mut sig);
        let wrapped = encrypt(&key, master);
        key.zeroize();
        Ok(BioInfo {
            method: "windows-hello".into(),
            challenge: B64.encode(challenge),
            wrapped: B64.encode(wrapped?),
        })
    }

    pub fn unlock(_app: &AppHandle, info: &BioInfo) -> Result<[u8; 32], String> {
        let challenge = B64.decode(&info.challenge).map_err(|e| e.to_string())?;
        let wrapped = B64.decode(&info.wrapped).map_err(|e| e.to_string())?;
        let mut sig = sign(&challenge, false)?;
        let mut key = kek(&mut sig);
        let res = decrypt(&key, &wrapped);
        key.zeroize();
        let mut plain = res.map_err(|_| "Windows Hello passt nicht mehr zum Tresor. Bitte mit Code entsperren und Windows Hello neu einschalten.".to_string())?;
        to_key(&mut plain)
    }

    pub fn forget(_app: &AppHandle) {
        let _ = KeyCredentialManager::DeleteAsync(&HSTRING::from(CREDENTIAL)).and_then(|op| op.join());
    }
}

// ---------------------------------------------------------------- Android

#[cfg(target_os = "android")]
mod imp {
    use super::*;
    use base64::{engine::general_purpose::STANDARD as B64, Engine};
    use tauri_plugin_biometric::{AuthOptions, BiometricExt, BiometryType};
    use zeroize::Zeroize;

    pub fn status(app: &AppHandle) -> BioStatus {
        match app.biometric().status() {
            Ok(s) => BioStatus {
                supported: true,
                available: s.is_available,
                kind: match s.biometry_type {
                    BiometryType::FaceID => "face".into(),
                    _ => "fingerprint".into(),
                },
                reason: if s.is_available {
                    None
                } else {
                    Some(s.error.unwrap_or_else(|| "Kein Fingerabdruck im System eingerichtet.".into()))
                },
            },
            Err(e) => BioStatus {
                supported: true,
                available: false,
                kind: "fingerprint".into(),
                reason: Some(e.to_string()),
            },
        }
    }

    fn options() -> AuthOptions {
        AuthOptions {
            allow_device_credential: false,
            cancel_title: Some("Code verwenden".into()),
            title: Some("LT4-Docs entsperren".into()),
            subtitle: Some("Fingerabdruck auflegen".into()),
            confirmation_required: Some(false),
            ..Default::default()
        }
    }

    pub fn enroll(app: &AppHandle, master: &[u8; 32]) -> Result<BioInfo, String> {
        let mut plain = B64.encode(master);
        let mut opts = options();
        opts.data_to_encrypt = Some(plain.clone());
        plain.zeroize();
        let res = app
            .biometric()
            .biometric_cipher("Fingerabdruck für LT4-Docs einschalten".into(), opts)
            .map_err(|e| e.to_string())?;
        Ok(BioInfo {
            method: "android".into(),
            challenge: String::new(),
            wrapped: res.data,
        })
    }

    pub fn unlock(app: &AppHandle, info: &BioInfo) -> Result<[u8; 32], String> {
        let mut opts = options();
        opts.data_to_decrypt = Some(info.wrapped.clone());
        let res = app
            .biometric()
            .biometric_cipher(REASON.into(), opts)
            .map_err(|e| {
                let t = e.to_string();
                if t.contains("cipher") || t.contains("invalid") || t.contains("Invalid") {
                    "Die Fingerabdrücke im System haben sich geändert. Bitte mit Code entsperren und den Fingerabdruck neu einschalten.".to_string()
                } else {
                    t
                }
            })?;
        let mut data = res.data;
        let decoded = B64.decode(&data).map_err(|e| e.to_string());
        data.zeroize();
        let mut raw = decoded?;
        to_key(&mut raw)
    }

    pub fn forget(_app: &AppHandle) {}
}

// ---------------------------------------------------------------- macOS, iOS

#[cfg(any(target_os = "macos", target_os = "ios"))]
mod imp {
    use super::*;
    use crate::vault::{keyring_delete_named, keyring_load_named, keyring_store_named, KEYRING_BIO};
    use tauri_plugin_biometric::{AuthOptions, BiometricExt, BiometryType};

    pub fn status(app: &AppHandle) -> BioStatus {
        match app.biometric().status() {
            Ok(s) => BioStatus {
                supported: true,
                available: s.is_available,
                kind: match s.biometry_type {
                    BiometryType::FaceID => "face".into(),
                    _ => "touch-id".into(),
                },
                reason: if s.is_available {
                    None
                } else {
                    Some(s.error.unwrap_or_else(|| "Touch ID oder Face ID ist nicht eingerichtet.".into()))
                },
            },
            Err(e) => BioStatus {
                supported: true,
                available: false,
                kind: "touch-id".into(),
                reason: Some(e.to_string()),
            },
        }
    }

    fn ask(app: &AppHandle, reason: &str) -> Result<(), String> {
        app.biometric()
            .authenticate(
                reason.into(),
                AuthOptions {
                    allow_device_credential: false,
                    cancel_title: Some("Code verwenden".into()),
                    fallback_title: Some("Code verwenden".into()),
                    ..Default::default()
                },
            )
            .map_err(|e| e.to_string())
    }

    pub fn enroll(app: &AppHandle, master: &[u8; 32]) -> Result<BioInfo, String> {
        ask(app, "Entsperren für LT4-Docs einschalten")?;
        if !keyring_store_named(KEYRING_BIO, master) {
            return Err("Der Schlüsselbund ist nicht erreichbar.".into());
        }
        Ok(BioInfo {
            method: std::env::consts::OS.into(),
            ..Default::default()
        })
    }

    pub fn unlock(app: &AppHandle, _info: &BioInfo) -> Result<[u8; 32], String> {
        ask(app, REASON)?;
        keyring_load_named(KEYRING_BIO).ok_or_else(|| {
            "Schlüssel nicht im Schlüsselbund. Bitte mit Code entsperren und das Entsperren per Touch ID oder Face ID neu einschalten.".to_string()
        })
    }

    pub fn forget(_app: &AppHandle) {
        keyring_delete_named(KEYRING_BIO);
    }
}

// ---------------------------------------------------------------- Linux / Rest

#[cfg(not(any(target_os = "windows", target_os = "android", target_os = "macos", target_os = "ios")))]
mod imp {
    use super::*;

    pub fn status(_app: &AppHandle) -> BioStatus {
        BioStatus {
            supported: false,
            available: false,
            kind: "none".into(),
            reason: Some("Unter Linux gibt es noch keine einheitliche Fingerabdruck-Schnittstelle.".into()),
        }
    }
    pub fn enroll(_app: &AppHandle, _master: &[u8; 32]) -> Result<BioInfo, String> {
        Err("Auf diesem System nicht verfügbar.".into())
    }
    pub fn unlock(_app: &AppHandle, _info: &BioInfo) -> Result<[u8; 32], String> {
        Err("Auf diesem System nicht verfügbar.".into())
    }
    pub fn forget(_app: &AppHandle) {}
}

#[allow(dead_code)]
fn to_key(raw: &mut Vec<u8>) -> Result<[u8; 32], String> {
    use zeroize::Zeroize;
    if raw.len() != 32 {
        raw.zeroize();
        return Err("Beschädigter Schlüssel".into());
    }
    let mut k = [0u8; 32];
    k.copy_from_slice(raw);
    raw.zeroize();
    Ok(k)
}

pub use imp::{enroll, forget, status, unlock};
