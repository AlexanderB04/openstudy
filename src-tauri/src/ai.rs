//! Optional local AI helper.
//!
//! Uses a plain HTTP request to a service listening on localhost (Ollama by
//! default). Nothing is enabled by default and only local addresses are
//! accepted so notes never leave the machine.

use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::Duration;

use crate::model::CardSuggestion;

fn parse_local_endpoint(endpoint: &str) -> Result<(String, u16, String), String> {
    let trimmed = endpoint.trim().trim_end_matches('/');
    let rest = trimmed.strip_prefix("http://").ok_or_else(|| {
        "Nur lokale HTTP-Adressen (http://localhost oder http://127.0.0.1) werden unterstützt."
            .to_string()
    })?;
    if rest.contains('@') || rest.chars().any(|character| character.is_whitespace()) {
        return Err("Ungültige lokale KI-Adresse.".to_string());
    }
    let (host_port, base_path) = match rest.split_once('/') {
        Some((host, path)) => (host, format!("/{}", path.trim_end_matches('/'))),
        None => (rest, String::new()),
    };
    let (host, port) = match host_port.split_once(':') {
        Some((host, port)) => (
            host,
            port.parse::<u16>()
                .map_err(|_| "Ungültiger Port in der KI-Adresse.".to_string())?,
        ),
        None => (host_port, 80),
    };
    if host != "localhost" && host != "127.0.0.1" {
        return Err(
            "Aus Datenschutzgründen werden nur lokale Adressen (localhost/127.0.0.1) unterstützt."
                .to_string(),
        );
    }
    Ok((host.to_string(), port, base_path))
}

fn decode_chunked(body: &str) -> Result<String, String> {
    let mut result = String::new();
    let mut rest = body;
    loop {
        let Some((size_line, after)) = rest.split_once("\r\n") else {
            return Err("Antwort des KI-Dienstes konnte nicht gelesen werden.".to_string());
        };
        let size_text = size_line.split(';').next().unwrap_or("").trim();
        let size = usize::from_str_radix(size_text, 16)
            .map_err(|_| "Antwort des KI-Dienstes hatte ein ungültiges Format.".to_string())?;
        if size == 0 {
            break;
        }
        if after.len() < size {
            return Err("Antwort des KI-Dienstes war unvollständig.".to_string());
        }
        result.push_str(&after[..size]);
        rest = after.get(size + 2..).unwrap_or("");
    }
    Ok(result)
}

fn parse_card_array(response: &str, count: usize) -> Result<Vec<CardSuggestion>, String> {
    let trimmed = response.trim();
    let without_fence = if trimmed.starts_with("```") {
        let inner = trimmed
            .split_once('\n')
            .map(|(_, rest)| rest)
            .unwrap_or(trimmed);
        inner.trim_end_matches("```").trim()
    } else {
        trimmed
    };
    let start = without_fence
        .find('[')
        .ok_or_else(|| "Die KI hat kein JSON-Array mit Karten geliefert.".to_string())?;
    let end = without_fence
        .rfind(']')
        .ok_or_else(|| "Die KI hat kein vollständiges JSON-Array geliefert.".to_string())?;
    if end < start {
        return Err("Die KI hat kein gültiges JSON-Array geliefert.".to_string());
    }
    let value: serde_json::Value = serde_json::from_str(&without_fence[start..=end])
        .map_err(|error| format!("KI-Antwort war kein gültiges JSON: {error}"))?;
    let items = value
        .as_array()
        .ok_or_else(|| "KI-Antwort war keine Liste von Karten.".to_string())?;
    let mut suggestions = Vec::new();
    for item in items {
        let front = item
            .get("front")
            .or_else(|| item.get("question"))
            .and_then(|value| value.as_str())
            .unwrap_or("")
            .trim();
        let back = item
            .get("back")
            .or_else(|| item.get("answer"))
            .and_then(|value| value.as_str())
            .unwrap_or("")
            .trim();
        if front.is_empty() || back.is_empty() {
            continue;
        }
        suggestions.push(CardSuggestion {
            front: front.chars().take(240).collect(),
            back: back.chars().take(400).collect(),
        });
        if suggestions.len() >= count {
            break;
        }
    }
    if suggestions.is_empty() {
        return Err("Die KI hat keine verwertbaren Karten vorgeschlagen.".to_string());
    }
    Ok(suggestions)
}

pub fn suggest_cards(
    endpoint: &str,
    model: &str,
    note_body: &str,
    count: u8,
) -> Result<Vec<CardSuggestion>, String> {
    let model = model.trim();
    if model.is_empty() {
        return Err("Bitte ein lokales KI-Modell angeben (z. B. llama3.2).".to_string());
    }
    let count = count.clamp(1, 12);
    let (host, port, base_path) = parse_local_endpoint(endpoint)?;
    let text: String = if note_body.chars().count() > 6000 {
        note_body.chars().take(6000).collect()
    } else {
        note_body.to_string()
    };
    let prompt = format!(
        "Du erstellst Karteikarten für eine Lern-App. Antworte ausschließlich mit einem JSON-Array von höchstens {count} Objekten mit den Feldern \"front\" (kurze Frage) und \"back\" (präzise Antwort), ohne Erklärung und ohne Markdown. Verwende nur den folgenden Stoff:\n\n{text}"
    );
    let payload = serde_json::json!({
        "model": model,
        "prompt": prompt,
        "stream": false,
        "format": "json",
    })
    .to_string();
    let address = format!("{host}:{port}");
    let mut stream = TcpStream::connect(&address)
        .map_err(|error| format!("Lokaler KI-Dienst nicht erreichbar ({address}): {error}"))?;
    let _ = stream.set_read_timeout(Some(Duration::from_secs(180)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(10)));

    let path = format!("{base_path}/api/generate");
    let request = format!(
        "POST {path} HTTP/1.1\r\nHost: {address}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{payload}",
        payload.len()
    );
    stream
        .write_all(request.as_bytes())
        .map_err(|error| format!("Anfrage an den lokalen KI-Dienst fehlgeschlagen: {error}"))?;

    let mut raw = Vec::new();
    stream.read_to_end(&mut raw).map_err(|error| {
        format!("Antwort des lokalen KI-Dienstes konnte nicht gelesen werden: {error}")
    })?;
    let response = String::from_utf8_lossy(&raw);
    let (headers, body) = response.split_once("\r\n\r\n").ok_or_else(|| {
        "Der lokale KI-Dienst hat keine gültige HTTP-Antwort geliefert.".to_string()
    })?;
    let status_line = headers.lines().next().unwrap_or("");
    if !status_line.contains(" 200 ") {
        let snippet: String = body.trim().chars().take(240).collect();
        return Err(format!(
            "Der lokale KI-Dienst meldet einen Fehler: {status_line} {snippet}"
        ));
    }
    let decoded = if headers
        .to_lowercase()
        .contains("transfer-encoding: chunked")
    {
        decode_chunked(body)?
    } else {
        body.to_string()
    };
    let envelope: serde_json::Value = serde_json::from_str(&decoded)
        .map_err(|error| format!("Antwort des KI-Dienstes war kein JSON: {error}"))?;
    let content = envelope
        .get("response")
        .and_then(|value| value.as_str())
        .ok_or_else(|| {
            "Der KI-Dienst hat kein Ollama-kompatibles Antwortfeld geliefert.".to_string()
        })?;
    parse_card_array(content, count as usize)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    #[test]
    fn validates_local_endpoints_and_parses_cards() {
        assert!(parse_local_endpoint("http://localhost:11434").is_ok());
        assert!(parse_local_endpoint("http://127.0.0.1:8080/").is_ok());
        assert!(parse_local_endpoint("https://localhost:11434").is_err());
        assert!(parse_local_endpoint("http://example.org:11434").is_err());
        assert!(parse_local_endpoint("http://127.0.0.1:abc").is_err());

        let cards = parse_card_array(
            "```json\n[{\"front\":\"Frage 1\",\"question\":\"\",\"back\":\"Antwort 1\"},{\"question\":\"Frage 2\",\"answer\":\"Antwort 2\"},{\"front\":\"\",\"back\":\"leer\"}]\n```",
            5,
        )
        .unwrap();
        assert_eq!(cards.len(), 2);
        assert_eq!(cards[0].front, "Frage 1");
        assert_eq!(cards[1].back, "Antwort 2");
        assert!(parse_card_array("kein json", 3).is_err());
    }

    #[test]
    fn talks_to_local_ollama_compatible_endpoint() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let handle = std::thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            let mut buffer = [0u8; 4096];
            let _ = socket.read(&mut buffer);
            let body = r#"{"response":"[{\"front\":\"Was ist 2+2?\",\"back\":\"4\"}]"}"#;
            let response = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.len(),
                body
            );
            let _ = socket.write_all(response.as_bytes());
        });
        let cards = suggest_cards(
            &format!("http://127.0.0.1:{port}"),
            "test-model",
            "## Mathematik\n\n2 + 2 = 4",
            3,
        )
        .unwrap();
        handle.join().unwrap();
        assert_eq!(cards.len(), 1);
        assert_eq!(cards[0].front, "Was ist 2+2?");
        assert_eq!(cards[0].back, "4");
    }
}
