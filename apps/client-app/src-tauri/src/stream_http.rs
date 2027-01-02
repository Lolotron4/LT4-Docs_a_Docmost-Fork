// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//! Abfragen für den Stream-Player: Die Oberfläche darf nur mit den festen
//! Servern von YouTube, Twitch und Odysee sprechen, und nur über https.

use serde::Serialize;
use std::collections::HashMap;
use std::io::Read;
use std::time::Duration;

/// Gleiche Liste wie STREAM_API_HOSTS in packages/editor-ext
const HOSTS: [&str; 4] = ["www.youtube.com", "gql.twitch.tv", "api.na-backend.odysee.com", "api.odysee.live"];
const HEADERS: [&str; 4] = ["client-id", "content-type", "cookie", "accept-language"];
const MAX_BYTES: u64 = 5 * 1024 * 1024;
/// YouTube liefert unbekannten Programmen eine andere Seite
const USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

#[derive(Serialize)]
pub struct StreamReply {
    pub status: u16,
    pub text: String,
}

fn checked(url: &str) -> Result<tauri::Url, String> {
    let parsed: tauri::Url = url.parse().map_err(|_| "invalid".to_string())?;
    let known = parsed.host_str().is_some_and(|h| HOSTS.contains(&h));
    if parsed.scheme() != "https" || parsed.port().is_some() || !known {
        return Err("invalid".into());
    }
    Ok(parsed)
}

pub fn request(
    url: &str,
    method: &str,
    headers: HashMap<String, String>,
    body: Option<String>,
) -> Result<StreamReply, String> {
    let mut target = checked(url)?;
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(10))
        .try_proxy_from_env(true)
        .redirects(0)
        .user_agent(USER_AGENT)
        .build();
    for _ in 0..4 {
        let mut req = agent.request(if method == "POST" { "POST" } else { "GET" }, target.as_str());
        for (k, v) in &headers {
            if HEADERS.contains(&k.as_str()) {
                req = req.set(k, v);
            }
        }
        let res = match &body {
            Some(b) => req.send_string(b),
            None => req.call(),
        };
        let res = match res {
            Ok(r) | Err(ureq::Error::Status(_, r)) => r,
            Err(ureq::Error::Transport(_)) => return Err("unavailable".into()),
        };
        if (300..400).contains(&res.status()) {
            if let Some(next) = res.header("location") {
                target = checked(target.join(next).map_err(|_| "invalid".to_string())?.as_str())?;
                continue;
            }
        }
        let status = res.status();
        let mut bytes = Vec::new();
        res.into_reader().take(MAX_BYTES).read_to_end(&mut bytes).map_err(|_| "unavailable".to_string())?;
        return Ok(StreamReply { status, text: String::from_utf8_lossy(&bytes).into_owned() });
    }
    Err("unavailable".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_known_hosts() {
        assert!(checked("https://www.youtube.com/@x/live").is_ok());
        for url in [
            "http://www.youtube.com/",
            "https://www.youtube.com:8443/",
            "https://www.youtube.com.example.org/",
            "https://example.org/?www.youtube.com",
            "https://www.youtube.com@example.org/",
            "file:///etc/passwd",
        ] {
            assert!(checked(url).is_err(), "{url}");
        }
    }
}
