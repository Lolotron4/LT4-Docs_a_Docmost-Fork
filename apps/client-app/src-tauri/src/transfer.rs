// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//! Alle App-Daten in eine Datei (.lt4app) schreiben und auf einem anderen Gerät oder nach einer
//! Neuinstallation wieder einlesen.
//!
//! Aufbau der Datei (Beschreibung auch in docs/lt4/client-app.md):
//!   "LT4APP1\n" | u32 LE Länge | Kopf (JSON) | Datensätze
//! Datensatz: u64 LE Länge | 24 Byte Nonce | XChaCha20-Poly1305-Daten.
//! Klartext eines Datensatzes: Art (1 Byte) | u16 LE Namenslänge | Name | Inhalt.
//! Mitgeprüft werden der Kopf und die laufende Nummer, der letzte Datensatz nennt die Anzahl. Fehlende, vertauschte
//! oder veränderte Teile fallen damit auf.
//!
//! Mit Passwort entsteht der Schlüssel per Argon2id daraus. Ohne Passwort steht der Schlüssel offen im Kopf: Das schützt
//! nichts, hält aber die Prüfung auf Schäden und den Aufbau für beide Fälle gleich.

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use chacha20poly1305::{
    aead::{Aead, KeyInit, Payload},
    XChaCha20Poly1305, XNonce,
};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::{Read, Write};
use std::path::Path;
use zeroize::Zeroize;

use crate::vault::{self, atomic_write, safe_name};

const MAGIC: &[u8; 8] = b"LT4APP1\n";
const MAX_HEADER: u32 = 16 * 1024;
const KIND_META: u8 = b'M';
const KIND_DATA: u8 = b'D';
const KIND_FILE: u8 = b'F';
const KIND_END: u8 = b'E';
/// Zwischenlager beim Einlesen, liegt im Tresor-Ordner.
const STAGE: &str = "import";
/// Liegt diese Datei im Zwischenlager, ist es vollständig und darf die alten Daten ersetzen.
const READY: &str = "READY";

const DAMAGED: &str = "Die Datei ist beschädigt oder unvollständig.";
const WRONG_PASSWORD: &str = "Falsches Passwort oder beschädigte Datei.";

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Header {
    app_version: String,
    /// Unix-Sekunden
    created_at: u64,
    /// Mit Passwort: Salz für Argon2id (Base64)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    salt: Option<String>,
    /// Ohne Passwort: der Schlüssel selbst (Base64)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    key: Option<String>,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TransferInfo {
    pub app_version: String,
    pub created_at: u64,
    pub encrypted: bool,
    /// Angaben der Oberfläche (JSON). Fehlt, solange das Passwort nicht eingegeben ist.
    pub meta: Option<String>,
}

#[derive(Serialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    pub items: u64,
    pub bytes: u64,
    /// Einträge, die sich im Tresor nicht mehr entschlüsseln ließen und deshalb fehlen.
    pub skipped: u64,
    /// Die geschriebene Datei wurde noch einmal gelesen und geprüft.
    pub verified: bool,
}

fn io(e: std::io::Error) -> String {
    e.to_string()
}

fn key_from(raw: &str) -> Result<[u8; 32], String> {
    B64.decode(raw)
        .ok()
        .and_then(|v| v.try_into().ok())
        .ok_or_else(|| DAMAGED.to_string())
}

fn aad(head_hash: &[u8; 32], index: u64) -> [u8; 40] {
    let mut out = [0u8; 40];
    out[..32].copy_from_slice(head_hash);
    out[32..].copy_from_slice(&index.to_le_bytes());
    out
}

// ---------- Schreiben ----------

struct Writer<W: Write> {
    out: W,
    cipher: XChaCha20Poly1305,
    head_hash: [u8; 32],
    index: u64,
}

impl<W: Write> Writer<W> {
    fn new(mut out: W, app_version: &str, password: Option<&str>) -> Result<Self, String> {
        let mut header = Header {
            app_version: app_version.into(),
            created_at: vault::now(),
            salt: None,
            key: None,
        };
        let mut key = match password {
            Some(p) => {
                vault::validate_secret("password", p)?;
                let mut salt = [0u8; 16];
                rand::thread_rng().fill_bytes(&mut salt);
                header.salt = Some(B64.encode(salt));
                vault::derive_key(p, &salt)?
            }
            None => {
                let k = vault::random_key();
                header.key = Some(B64.encode(k));
                k
            }
        };
        let json = serde_json::to_vec(&header).map_err(|e| e.to_string())?;
        let mut head = MAGIC.to_vec();
        head.extend_from_slice(&(json.len() as u32).to_le_bytes());
        head.extend_from_slice(&json);
        out.write_all(&head).map_err(io)?;
        let cipher = XChaCha20Poly1305::new((&key).into());
        key.zeroize();
        Ok(Writer { out, cipher, head_hash: Sha256::digest(&head).into(), index: 0 })
    }

    fn record(&mut self, kind: u8, name: &str, content: &[u8]) -> Result<(), String> {
        let mut plain = Vec::with_capacity(3 + name.len() + content.len());
        plain.push(kind);
        plain.extend_from_slice(&(name.len() as u16).to_le_bytes());
        plain.extend_from_slice(name.as_bytes());
        plain.extend_from_slice(content);
        let mut nonce = [0u8; 24];
        rand::thread_rng().fill_bytes(&mut nonce);
        let ct = self
            .cipher
            .encrypt(
                XNonce::from_slice(&nonce),
                Payload { msg: &plain, aad: &aad(&self.head_hash, self.index) },
            )
            .map_err(|_| "Verschlüsseln fehlgeschlagen".to_string());
        plain.zeroize();
        let ct = ct?;
        self.out.write_all(&((nonce.len() + ct.len()) as u64).to_le_bytes()).map_err(io)?;
        self.out.write_all(&nonce).map_err(io)?;
        self.out.write_all(&ct).map_err(io)?;
        self.index += 1;
        Ok(())
    }

    fn finish(mut self) -> Result<W, String> {
        let count = self.index;
        self.record(KIND_END, "", &count.to_le_bytes())?;
        self.out.flush().map_err(io)?;
        Ok(self.out)
    }
}

/// Namen (ohne ".bin") in einem Ordner des Tresors, sortiert.
fn names(dir: &Path) -> Result<Vec<String>, String> {
    if !dir.exists() {
        return Ok(vec![]);
    }
    let mut out = vec![];
    for entry in fs::read_dir(dir).map_err(io)? {
        let file = entry.map_err(io)?.file_name().to_string_lossy().into_owned();
        if let Some(name) = file.strip_suffix(".bin") {
            if safe_name(name).is_ok() {
                out.push(name.to_string());
            }
        }
    }
    out.sort();
    Ok(out)
}

/// Schreibt alle Daten des Tresors nach `out`. `meta` sind Angaben der Oberfläche (JSON).
pub fn export<W: Write>(
    dir: &Path,
    master: &[u8; 32],
    app_version: &str,
    password: Option<&str>,
    meta: &str,
    out: W,
) -> Result<(ExportResult, W), String> {
    let mut w = Writer::new(out, app_version, password)?;
    w.record(KIND_META, "meta", meta.as_bytes())?;
    let mut res = ExportResult::default();
    for (kind, sub) in [(KIND_DATA, "data"), (KIND_FILE, "files")] {
        for name in names(&dir.join(sub))? {
            let blob = fs::read(dir.join(sub).join(format!("{name}.bin"))).map_err(io)?;
            let mut plain = match vault::decrypt(master, &blob) {
                Ok(p) => p,
                // Ein kaputtes Bild soll nicht die ganze Sicherung verhindern, die Seitenliste schon.
                Err(_) if name != "state" => {
                    res.skipped += 1;
                    continue;
                }
                Err(e) => return Err(e),
            };
            let written = w.record(kind, &name, &plain);
            res.items += 1;
            res.bytes += plain.len() as u64;
            plain.zeroize();
            written?;
        }
    }
    Ok((res, w.finish()?))
}

// ---------- Lesen ----------

struct Reader<R: Read> {
    input: R,
    header: Header,
    head_hash: [u8; 32],
    cipher: Option<XChaCha20Poly1305>,
    index: u64,
}

struct Record {
    kind: u8,
    name: String,
    content: Vec<u8>,
}

impl<R: Read> Reader<R> {
    fn new(mut input: R) -> Result<Self, String> {
        let foreign = || "Das ist keine Datei mit LT4-Docs App-Daten (.lt4app).".to_string();
        let mut magic = [0u8; 8];
        input.read_exact(&mut magic).map_err(|_| foreign())?;
        if &magic != MAGIC {
            // Gleicher Anfang, andere Nummer: ein späteres Format
            return Err(if magic.starts_with(b"LT4APP") {
                "Die Datei stammt aus einer neueren App. Bitte zuerst diese App aktualisieren.".into()
            } else {
                foreign()
            });
        }
        let mut len = [0u8; 4];
        input.read_exact(&mut len).map_err(|_| DAMAGED)?;
        if u32::from_le_bytes(len) > MAX_HEADER {
            return Err(DAMAGED.into());
        }
        let mut json = vec![0u8; u32::from_le_bytes(len) as usize];
        input.read_exact(&mut json).map_err(|_| DAMAGED)?;
        let header: Header = serde_json::from_slice(&json).map_err(|_| DAMAGED)?;
        let mut hash = Sha256::new();
        hash.update(magic);
        hash.update(len);
        hash.update(&json);
        Ok(Reader { input, header, head_hash: hash.finalize().into(), cipher: None, index: 0 })
    }

    /// Schlüssel bestimmen. false, wenn ein Passwort nötig ist und fehlt.
    fn unlock(&mut self, password: Option<&str>) -> Result<bool, String> {
        let mut key = match (&self.header.salt, &self.header.key, password) {
            (Some(salt), _, Some(p)) => vault::derive_key(p, &B64.decode(salt).map_err(|_| DAMAGED)?)?,
            (Some(_), _, None) => return Ok(false),
            (None, Some(k), _) => key_from(k)?,
            (None, None, _) => return Err(DAMAGED.into()),
        };
        self.cipher = Some(XChaCha20Poly1305::new((&key).into()));
        key.zeroize();
        Ok(true)
    }

    fn next(&mut self) -> Result<Record, String> {
        let cipher = self.cipher.as_ref().ok_or("Bitte das Passwort eingeben.")?;
        let mut len = [0u8; 8];
        self.input.read_exact(&mut len).map_err(|_| DAMAGED)?;
        let len = u64::from_le_bytes(len);
        // Nicht vorab reservieren: Die Länge ist noch ungeprüft.
        let mut blob = Vec::new();
        (&mut self.input).take(len).read_to_end(&mut blob).map_err(io)?;
        if blob.len() as u64 != len || blob.len() < 24 + 16 {
            return Err(DAMAGED.into());
        }
        let plain = cipher
            .decrypt(
                XNonce::from_slice(&blob[..24]),
                Payload { msg: &blob[24..], aad: &aad(&self.head_hash, self.index) },
            )
            .map_err(|_| {
                let first = self.index == 0 && self.header.salt.is_some();
                if first { WRONG_PASSWORD } else { DAMAGED }
            })?;
        self.index += 1;
        let name_len = match plain.get(1..3) {
            Some(b) => u16::from_le_bytes([b[0], b[1]]) as usize,
            None => return Err(DAMAGED.into()),
        };
        let name = plain.get(3..3 + name_len).ok_or(DAMAGED)?;
        Ok(Record {
            kind: plain[0],
            name: String::from_utf8(name.to_vec()).map_err(|_| DAMAGED)?,
            content: plain[3 + name_len..].to_vec(),
        })
    }

    fn meta(&mut self) -> Result<String, String> {
        let r = self.next()?;
        if r.kind != KIND_META {
            return Err(DAMAGED.into());
        }
        String::from_utf8(r.content).map_err(|_| DAMAGED.into())
    }

    /// Alle Einträge nach den Angaben. Erfolg nur, wenn die Datei vollständig ist.
    fn each(&mut self, mut f: impl FnMut(Record) -> Result<(), String>) -> Result<(), String> {
        loop {
            let before = self.index;
            let r = self.next()?;
            if r.kind == KIND_END {
                let complete = r.content == before.to_le_bytes();
                let at_end = self.input.read(&mut [0u8; 1]).map_err(io)? == 0;
                return if complete && at_end { Ok(()) } else { Err(DAMAGED.into()) };
            }
            f(r)?;
        }
    }
}

/// Kopf lesen und, wenn möglich, das Passwort prüfen.
pub fn inspect<R: Read>(input: R, password: Option<&str>) -> Result<TransferInfo, String> {
    let mut r = Reader::new(input)?;
    let meta = if r.unlock(password)? { Some(r.meta()?) } else { None };
    Ok(TransferInfo {
        app_version: r.header.app_version.clone(),
        created_at: r.header.created_at,
        encrypted: r.header.salt.is_some(),
        meta,
    })
}

/// Ganze Datei lesen und prüfen, ohne etwas zu übernehmen.
pub fn verify<R: Read>(input: R, password: Option<&str>) -> Result<(), String> {
    let mut r = Reader::new(input)?;
    r.unlock(password)?;
    r.meta()?;
    r.each(|_| Ok(()))
}

/// Ersetzt alle Daten des Tresors durch den Inhalt der Datei. Die alten Daten bleiben unangetastet, bis die neue
/// Datei vollständig gelesen und geprüft ist.
pub fn import<R: Read>(dir: &Path, master: &[u8; 32], input: R, password: Option<&str>) -> Result<(), String> {
    recover(dir)?;
    let stage = dir.join(STAGE);
    let staged = (|| {
        for sub in ["data", "files"] {
            fs::create_dir_all(stage.join(sub)).map_err(io)?;
        }
        let mut r = Reader::new(input)?;
        r.unlock(password)?;
        r.meta()?;
        let mut has_state = false;
        r.each(|mut rec| {
            let sub = match rec.kind {
                KIND_DATA => "data",
                KIND_FILE => "files",
                _ => return Err(DAMAGED.into()),
            };
            has_state |= sub == "data" && rec.name == "state";
            let blob = vault::encrypt(master, &rec.content);
            rec.content.zeroize();
            fs::write(stage.join(sub).join(format!("{}.bin", safe_name(&rec.name)?)), blob?).map_err(io)
        })?;
        if !has_state {
            return Err("In der Datei fehlt das Notizbuch.".to_string());
        }
        atomic_write(&stage.join(READY), b"1")
    })();
    if let Err(e) = staged {
        let _ = fs::remove_dir_all(&stage);
        return Err(e);
    }
    recover(dir).map_err(|e| {
        format!("Die Daten sind gelesen, ließen sich aber noch nicht einsetzen. Bitte die App neu starten, dann geht es weiter. ({e})")
    })
}

/// Bringt ein unterbrochenes Einlesen zu Ende (vollständig gelesen) oder räumt es weg (abgebrochen).
/// Läuft auch beim Start der App. Mehrfaches Ausführen ist unschädlich.
pub fn recover(dir: &Path) -> Result<(), String> {
    let stage = dir.join(STAGE);
    if !stage.exists() {
        return Ok(());
    }
    if stage.join(READY).exists() {
        // "data" zuletzt: Scheitert es vorher, schreibt die App noch in den alten Stand, der ohnehin ersetzt wird.
        for sub in ["files", "data"] {
            let fresh = stage.join(sub);
            if fresh.exists() {
                let old = dir.join(sub);
                if old.exists() {
                    fs::remove_dir_all(&old).map_err(io)?;
                }
                fs::rename(&fresh, &old).map_err(io)?;
            }
        }
    }
    fs::remove_dir_all(&stage).map_err(io)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    const PW: &str = "geheimes Passwort";
    const META: &str = r#"{"pages":2}"#;

    struct Dir(PathBuf);
    impl Dir {
        fn new() -> Self {
            let d = std::env::temp_dir().join(format!("lt4-transfer-{}", rand::random::<u64>()));
            fs::create_dir_all(&d).unwrap();
            Dir(d)
        }
        fn put(&self, key: &[u8; 32], sub: &str, name: &str, content: &[u8]) {
            let p = self.0.join(sub).join(format!("{name}.bin"));
            atomic_write(&p, &vault::encrypt(key, content).unwrap()).unwrap();
        }
        fn get(&self, key: &[u8; 32], sub: &str, name: &str) -> Option<Vec<u8>> {
            let blob = fs::read(self.0.join(sub).join(format!("{name}.bin"))).ok()?;
            Some(vault::decrypt(key, &blob).unwrap())
        }
    }
    impl Drop for Dir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn sample(key: &[u8; 32]) -> Dir {
        let d = Dir::new();
        d.put(key, "data", "state", b"{\"pages\":[]}");
        d.put(key, "data", "page-1", "Grüße".as_bytes());
        d.put(key, "files", "bild", &[0u8, 255, 10, 13]);
        d
    }

    fn file(d: &Dir, key: &[u8; 32], pw: Option<&str>) -> Vec<u8> {
        export(&d.0, key, "0.27.0", pw, META, vec![]).unwrap().1
    }

    #[test]
    fn neues_geraet() {
        for pw in [Some(PW), None] {
            let (old_key, new_key) = (vault::random_key(), vault::random_key());
            let old = sample(&old_key);
            let bytes = file(&old, &old_key, pw);
            verify(&bytes[..], pw).unwrap();

            // Das neue Gerät hat schon etwas: wird vollständig ersetzt
            let new = Dir::new();
            new.put(&new_key, "data", "state", b"alt");
            new.put(&new_key, "data", "page-alt", b"alt");
            import(&new.0, &new_key, &bytes[..], pw).unwrap();
            assert_eq!(new.get(&new_key, "data", "page-1").unwrap(), "Grüße".as_bytes());
            assert_eq!(new.get(&new_key, "files", "bild").unwrap(), [0u8, 255, 10, 13]);
            assert!(new.get(&new_key, "data", "page-alt").is_none());
            assert!(!new.0.join(STAGE).exists());
        }
    }

    #[test]
    fn passwort() {
        let key = vault::random_key();
        let d = sample(&key);
        let bytes = file(&d, &key, Some(PW));
        let has = |needle: &[u8]| bytes.windows(needle.len()).any(|w| w == needle);
        assert!(!has("Grüße".as_bytes()) && !has(b"page-1") && !has(META.as_bytes()));

        let info = inspect(&bytes[..], None).unwrap();
        assert!(info.encrypted && info.meta.is_none());
        assert_eq!(inspect(&bytes[..], Some(PW)).unwrap().meta.unwrap(), META);
        assert_eq!(inspect(&bytes[..], Some("falsches Passwort")).unwrap_err(), WRONG_PASSWORD);
        assert!(export(&d.0, &key, "0", Some("kurz"), META, vec![]).is_err());

        // Falsches oder fehlendes Passwort lässt die vorhandenen Daten in Ruhe
        for pw in [Some("falsches Passwort"), None] {
            assert!(import(&d.0, &key, &bytes[..], pw).is_err());
            assert!(d.get(&key, "data", "page-1").is_some());
        }
    }

    #[test]
    fn schaden_faellt_auf() {
        let key = vault::random_key();
        let d = sample(&key);
        let good = file(&d, &key, None);
        // Abgeschnitten, an jeder Stelle
        for len in 0..good.len() {
            assert!(verify(&good[..len], None).is_err(), "Länge {len}");
        }
        // Jedes einzelne Byte zählt, auch im Kopf
        for i in 0..good.len() {
            let mut bad = good.clone();
            bad[i] ^= 1;
            assert!(verify(&bad[..], None).is_err(), "Byte {i}");
        }
        let mut longer = good.clone();
        longer.push(0);
        assert!(verify(&longer[..], None).is_err());

        // Eine halbe Datei ersetzt nichts
        let target = sample(&key);
        target.put(&key, "data", "page-1", b"behalten");
        assert!(import(&target.0, &key, &good[..good.len() - 5], None).is_err());
        assert_eq!(target.get(&key, "data", "page-1").unwrap(), b"behalten");
        assert!(!target.0.join(STAGE).exists());

        assert!(verify(&b"PK\x03\x04irgendeine ZIP"[..], None).unwrap_err().contains(".lt4app"));
        assert!(verify(&b"LT4APP2\nspaeter"[..], None).unwrap_err().contains("neueren App"));
    }

    #[test]
    fn keine_pfade_aus_der_datei() {
        let key = vault::random_key();
        let d = sample(&key);
        let mut w = Writer::new(vec![], "0", None).unwrap();
        w.record(KIND_META, "meta", b"{}").unwrap();
        w.record(KIND_DATA, "../../boese", b"x").unwrap();
        w.record(KIND_DATA, "state", b"{}").unwrap();
        assert!(import(&d.0, &key, &w.finish().unwrap()[..], None).is_err());
        assert!(d.get(&key, "data", "page-1").is_some());
    }

    #[test]
    fn kaputtes_bild_wird_gemeldet() {
        let key = vault::random_key();
        let d = sample(&key);
        fs::write(d.0.join("files").join("kaputt.bin"), b"quatsch").unwrap();
        let (res, bytes) = export(&d.0, &key, "0", None, META, vec![]).unwrap();
        assert_eq!((res.items, res.skipped), (3, 1));
        verify(&bytes[..], None).unwrap();
        fs::write(d.0.join("data").join("state.bin"), b"quatsch").unwrap();
        assert!(export(&d.0, &key, "0", None, META, vec![]).is_err());
    }

    #[test]
    fn absturz_beim_einsetzen() {
        let key = vault::random_key();
        // Vollständig gelesen, "files" schon getauscht, dann Absturz: geht beim Start weiter
        let d = sample(&key);
        d.put(&key, "import/data", "state", b"neu");
        fs::write(d.0.join(STAGE).join(READY), b"1").unwrap();
        recover(&d.0).unwrap();
        assert_eq!(d.get(&key, "data", "state").unwrap(), b"neu");
        assert!(d.get(&key, "data", "page-1").is_none());
        assert!(d.get(&key, "files", "bild").is_some());

        // Nur halb gelesen: wird weggeräumt, alte Daten bleiben
        let d = sample(&key);
        d.put(&key, "import/data", "state", b"halb");
        recover(&d.0).unwrap();
        assert!(d.get(&key, "data", "page-1").is_some());
        assert!(!d.0.join(STAGE).exists());
    }
}
