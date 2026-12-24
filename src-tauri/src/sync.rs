//! Encrypted WebDAV snapshot sync.
//!
//! Snapshots are zip backups of the workspace. When a passphrase is set the
//! archive is encrypted with AES-256-CBC (OpenSSL, PBKDF2). Upload and download
//! use `curl`, so no extra Rust dependencies are required and HTTPS works.

use std::fs;
use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};

pub fn fnv1a_hex(bytes: &[u8]) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in bytes {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

fn openssl_available() -> bool {
    Command::new("openssl")
        .arg("version")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|status| status.success())
        .unwrap_or(false)
}

pub fn validate_url(url: &str) -> Result<String, String> {
    let url = url.trim();
    if url.is_empty() || url.chars().any(|character| character.is_whitespace()) {
        return Err("Bitte eine gültige WebDAV-URL angeben.".to_string());
    }
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Die WebDAV-URL muss mit https:// oder http:// beginnen.".to_string());
    }
    Ok(url.to_string())
}

fn run_openssl(args: &[&str], secret: &str) -> Result<std::process::Output, String> {
    if !openssl_available() {
        return Err(
            "OpenSSL wurde nicht gefunden – Verschlüsselung ist nicht verfügbar.".to_string(),
        );
    }
    let mut child = Command::new("openssl")
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("OpenSSL konnte nicht gestartet werden: {error}"))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(secret.as_bytes())
            .and_then(|_| stdin.write_all(b"\n"))
            .map_err(|error| format!("Passphrase konnte nicht übergeben werden: {error}"))?;
    }
    child
        .wait_with_output()
        .map_err(|error| format!("OpenSSL fehlgeschlagen: {error}"))
}

pub fn encrypt_file(input: &str, output: &str, passphrase: &str) -> Result<(), String> {
    if passphrase.is_empty() {
        fs::copy(input, output).map_err(|error| format!("Kopie fehlgeschlagen: {error}"))?;
        return Ok(());
    }
    let args = [
        "enc",
        "-aes-256-cbc",
        "-salt",
        "-pbkdf2",
        "-md",
        "sha256",
        "-in",
        input,
        "-out",
        output,
        "-pass",
        "stdin",
    ];
    let output_result = run_openssl(&args, passphrase)?;
    if !output_result.status.success() {
        let _ = fs::remove_file(output);
        return Err("Verschlüsselung fehlgeschlagen.".to_string());
    }
    Ok(())
}

pub fn decrypt_file(input: &str, output: &str, passphrase: &str) -> Result<(), String> {
    if passphrase.is_empty() {
        fs::copy(input, output).map_err(|error| format!("Kopie fehlgeschlagen: {error}"))?;
        return Ok(());
    }
    let args = [
        "enc",
        "-d",
        "-aes-256-cbc",
        "-salt",
        "-pbkdf2",
        "-md",
        "sha256",
        "-in",
        input,
        "-out",
        output,
        "-pass",
        "stdin",
    ];
    let output_result = run_openssl(&args, passphrase)?;
    if !output_result.status.success() {
        let _ = fs::remove_file(output);
        return Err(
            "Entschlüsselung fehlgeschlagen – Passphrase falsch oder Datei beschädigt.".to_string(),
        );
    }
    Ok(())
}

fn curl_config(username: &str, password: &str) -> String {
    let escape = |value: &str| value.replace('\\', "\\\\").replace('"', "\\\"");
    format!("user = \"{}:{}\"\n", escape(username), escape(password))
}

fn run_curl(args: &[&str], username: &str, password: &str) -> Result<(String, String), String> {
    let mut command = Command::new("curl");
    command
        .args(args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let use_auth = !username.is_empty() || !password.is_empty();
    if use_auth {
        command.args(["--config", "-"]);
        command.stdin(Stdio::piped());
    } else {
        command.stdin(Stdio::null());
    }
    let mut child = command
        .spawn()
        .map_err(|error| format!("curl konnte nicht gestartet werden: {error}"))?;
    if use_auth {
        if let Some(mut stdin) = child.stdin.take() {
            let _ = stdin.write_all(curl_config(username, password).as_bytes());
        }
    }
    let output = child
        .wait_with_output()
        .map_err(|error| format!("curl fehlgeschlagen: {error}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if !output.status.success() {
        return Err(if stderr.is_empty() {
            "WebDAV-Anfrage fehlgeschlagen.".to_string()
        } else {
            format!("WebDAV-Anfrage fehlgeschlagen: {stderr}")
        });
    }
    Ok((stdout, stderr))
}

/// Downloads `url` to `dest`. Returns `Ok(false)` when the file does not exist (404).
pub fn remote_get(url: &str, username: &str, password: &str, dest: &Path) -> Result<bool, String> {
    let dest_str = dest
        .to_str()
        .ok_or_else(|| "Ungültiger temporärer Pfad.".to_string())?;
    let (code, _) = run_curl(
        &[
            "--silent",
            "--show-error",
            "--location",
            "--max-time",
            "120",
            "--output",
            dest_str,
            "--write-out",
            "%{http_code}",
            url,
        ],
        username,
        password,
    )?;
    match code.trim() {
        "200" | "206" => Ok(true),
        "404" => {
            let _ = fs::remove_file(dest);
            Ok(false)
        }
        other => Err(format!("WebDAV-Download fehlgeschlagen (HTTP {other}).")),
    }
}

pub fn remote_put(url: &str, username: &str, password: &str, source: &Path) -> Result<(), String> {
    let source_str = source
        .to_str()
        .ok_or_else(|| "Ungültiger temporärer Pfad.".to_string())?;
    let (code, _) = run_curl(
        &[
            "--silent",
            "--show-error",
            "--location",
            "--max-time",
            "120",
            "--upload-file",
            source_str,
            "--write-out",
            "%{http_code}",
            url,
        ],
        username,
        password,
    )?;
    match code.trim() {
        "200" | "201" | "204" => Ok(()),
        other => Err(format!("WebDAV-Upload fehlgeschlagen (HTTP {other}).")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_and_encrypts_roundtrip() {
        let hash = fnv1a_hex(b"OpenStudy");
        assert_eq!(hash.len(), 16);
        assert_ne!(hash, fnv1a_hex(b"openstudy"));

        let directory = tempfile::tempdir().unwrap();
        let plain = directory.path().join("plain.zip");
        let encrypted = directory.path().join("encrypted.osync");
        let decrypted = directory.path().join("decrypted.zip");
        fs::write(&plain, b"PK\x03\x04 secret study notes").unwrap();
        if openssl_available() {
            encrypt_file(
                plain.to_str().unwrap(),
                encrypted.to_str().unwrap(),
                "correct horse battery",
            )
            .unwrap();
            let encrypted_bytes = fs::read(&encrypted).unwrap();
            assert_ne!(encrypted_bytes, fs::read(&plain).unwrap());
            assert!(
                decrypt_file(
                    encrypted.to_str().unwrap(),
                    decrypted.to_str().unwrap(),
                    "wrong passphrase",
                )
                .is_err()
            );
            decrypt_file(
                encrypted.to_str().unwrap(),
                decrypted.to_str().unwrap(),
                "correct horse battery",
            )
            .unwrap();
            assert_eq!(fs::read(&decrypted).unwrap(), fs::read(&plain).unwrap());
        }
        assert!(
            validate_url("https://cloud.example/remote.php/dav/files/alex/openstudy.osync").is_ok()
        );
        assert!(validate_url("ftp://example.org/file").is_err());
        assert!(validate_url("https://example.org/a b").is_err());
    }
}
