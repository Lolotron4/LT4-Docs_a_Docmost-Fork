// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//! Sendeweg für die Spiele-Abfragen des Server-Status-Blocks. Die Pakete baut
//! und liest TypeScript (gemeinsam mit dem LT4-Server, game-query.ts). Hier
//! wird nur gesendet und empfangen, und zwar nur, was eine dieser Abfragen ist.

use crate::minecraft::{io_code, resolve, McResult};
use serde::Serialize;
use std::io::{Read, Write};
use std::net::{TcpStream, UdpSocket};
use std::time::{Duration, Instant};

const MAX_TCP: usize = 256 * 1024;
const MAX_PACKETS: usize = 16;
const SPLIT_WAIT: Duration = Duration::from_millis(300);
const RETRY: Duration = Duration::from_millis(1200);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UdpReply {
    pub packets: Vec<Vec<u8>>,
    pub ms: u64,
    pub local_port: u16,
}

#[derive(Serialize)]
pub struct TcpReply {
    pub data: Vec<u8>,
    pub ms: u64,
}

fn limit(timeout_ms: Option<u64>) -> Duration {
    Duration::from_millis(timeout_ms.unwrap_or(5000).clamp(100, 5000))
}

/// Steam, Hytale-Plugins, Veloren und die QUIC-Versionsfrage.
fn udp_allowed(p: &[u8]) -> bool {
    (p.len() <= 64 && (p.starts_with(b"\xff\xff\xff\xffTSource Engine Query\0") || p.starts_with(b"\xff\xff\xff\xffU")))
        || (p.len() == 9 && p.starts_with(b"HYQUERY\0"))
        || (p.len() == 263 && p.ends_with(b"veloren"))
        || (p.len() == 1200 && p.starts_with(&[0xc0, 0x1a, 0x2a, 0x3a, 0x4a]))
}

/// Terraria-Gruß oder einer der festen Statuspfade.
fn tcp_allowed(p: &[u8], http: bool) -> bool {
    if !http {
        return p.len() < 32 && p.get(2) == Some(&1) && p[4.min(p.len())..].starts_with(b"Terraria");
    }
    p.len() < 1024
        && [
            &b"GET /v2/server/status?players=true HTTP/1.1\r\n"[..],
            b"GET /Nitrado/Query HTTP/1.1\r\n",
            b"GET /v1/api/info HTTP/1.1\r\n",
            b"GET /v1/join HTTP/1.1\r\n",
        ]
        .iter()
        .any(|start| p.starts_with(start))
}

pub fn udp(host: &str, port: u16, payload: &[u8], local_port: u16, timeout_ms: Option<u64>) -> McResult<UdpReply> {
    if !udp_allowed(payload) {
        return Err("invalid".into());
    }
    let addr = resolve(host, port)?;
    let bind = if addr.is_ipv4() { "0.0.0.0" } else { "::" };
    let socket = UdpSocket::bind((bind, local_port)).map_err(|e| io_code(&e))?;
    let local_port = socket.local_addr().map(|a| a.port()).unwrap_or(0);
    let end = Instant::now() + limit(timeout_ms);
    let mut buf = [0u8; 8192];
    for _ in 0..3 {
        socket.send_to(payload, addr).map_err(|e| io_code(&e))?;
        let sent = Instant::now();
        let mut until = end.min(sent + RETRY);
        let mut packets: Vec<Vec<u8>> = Vec::new();
        let mut ms = 0;
        loop {
            let left = until.saturating_duration_since(Instant::now());
            if left.is_zero() {
                break;
            }
            socket.set_read_timeout(Some(left)).ok();
            // Windows meldet "nicht erreichbar" als Empfangsfehler: weiter warten
            let Ok((n, from)) = socket.recv_from(&mut buf) else { continue };
            if from.port() != port || from.ip() != addr.ip() {
                continue;
            }
            if packets.is_empty() {
                ms = sent.elapsed().as_millis() as u64;
            }
            packets.push(buf[..n].to_vec());
            // Aufgeteilte Steam-Antwort: kurz auf die übrigen Teile warten
            if !buf[..n].starts_with(&[0xfe, 0xff, 0xff, 0xff]) || packets.len() >= MAX_PACKETS {
                break;
            }
            until = Instant::now() + SPLIT_WAIT;
        }
        if !packets.is_empty() {
            return Ok(UdpReply { packets, ms, local_port });
        }
        if Instant::now() >= end {
            break;
        }
    }
    Err("timeout".into())
}

pub fn tcp(host: &str, port: u16, payload: &[u8], http: bool, timeout_ms: Option<u64>) -> McResult<TcpReply> {
    if !tcp_allowed(payload, http) {
        return Err("invalid".into());
    }
    let addr = resolve(host, port)?;
    let wait = limit(timeout_ms);
    let end = Instant::now() + wait;
    let mut stream = TcpStream::connect_timeout(&addr, wait).map_err(|e| io_code(&e))?;
    stream.set_write_timeout(Some(wait)).ok();
    let sent = Instant::now();
    stream.write_all(payload).map_err(|e| io_code(&e))?;
    let mut data = Vec::new();
    let mut ms = 0;
    let mut buf = [0u8; 8192];
    loop {
        let left = end.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return Err("timeout".into());
        }
        stream.set_read_timeout(Some(left)).ok();
        match stream.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => {
                if data.is_empty() {
                    ms = sent.elapsed().as_millis() as u64;
                }
                data.extend_from_slice(&buf[..n]);
            }
            Err(_) if !data.is_empty() => break,
            Err(e) => return Err(io_code(&e)),
        }
        if data.len() > MAX_TCP {
            return Err("protocol".into());
        }
        if if http { http_complete(&data) } else { data.len() >= 3 } {
            break;
        }
    }
    if data.is_empty() {
        return Err("protocol".into());
    }
    Ok(TcpReply { data, ms })
}

/// Manche Server halten die Verbindung trotz "Connection: close" offen.
fn http_complete(data: &[u8]) -> bool {
    let Some(end) = data.windows(4).position(|w| w == b"\r\n\r\n") else {
        return false;
    };
    let head = String::from_utf8_lossy(&data[..end]).to_ascii_lowercase();
    for line in head.lines() {
        if let Some(n) = line.strip_prefix("content-length:") {
            return n.trim().parse::<usize>().is_ok_and(|n| data.len() >= end + 4 + n);
        }
    }
    head.contains("chunked") && data.ends_with(b"0\r\n\r\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_known_queries() {
        assert!(udp("127.0.0.1", 9, b"hello", 0, Some(100)).is_err_and(|e| e == "invalid"));
        assert!(tcp("127.0.0.1", 9, b"GET /admin HTTP/1.1\r\n\r\n", true, Some(100)).is_err_and(|e| e == "invalid"));
        assert!(tcp("127.0.0.1", 9, b"\x01", false, Some(100)).is_err_and(|e| e == "invalid"));
    }

    #[test]
    fn udp_keeps_local_port_and_collects_split_replies() {
        let server = UdpSocket::bind("127.0.0.1:0").unwrap();
        let port = server.local_addr().unwrap().port();
        std::thread::spawn(move || {
            let mut b = [0u8; 2048];
            for _ in 0..2 {
                let (_, from) = server.recv_from(&mut b).unwrap();
                server.send_to(b"\xfe\xff\xff\xffA", from).unwrap();
                server.send_to(b"\xfe\xff\xff\xffB", from).unwrap();
            }
        });
        let q = b"\xff\xff\xff\xffU\xff\xff\xff\xff";
        let a = udp("127.0.0.1", port, q, 0, None).unwrap();
        assert_eq!(a.packets.len(), 2);
        let b = udp("127.0.0.1", port, q, a.local_port, None).unwrap();
        assert_eq!(a.local_port, b.local_port);
    }

    #[test]
    fn terraria_reply() {
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        std::thread::spawn(move || {
            let (mut s, _) = l.accept().unwrap();
            // Erst die Frage lesen: Schließen mit ungelesenen Daten bricht die
            // Verbindung ab, unter Windows geht dabei die Antwort verloren
            s.read_exact(&mut [0u8; 13]).unwrap();
            s.write_all(&[5, 0, 2, 0, 0]).unwrap();
        });
        let r = tcp("127.0.0.1", port, b"\x0d\x00\x01\x09Terraria1", false, None).unwrap();
        assert_eq!(r.data[2], 2);
    }
}
