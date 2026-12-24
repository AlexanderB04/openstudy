//! Optional OCR for photos and scans.
//!
//! On macOS the built-in Vision framework is used through a small Swift
//! script. No network access is involved. On other platforms a friendly error
//! is returned until a platform-specific recognizer is added.

use std::io::Write;
use std::process::{Command, Stdio};

const VISION_SCRIPT: &str = r#"
import Foundation
import Vision
import AppKit

let path = CommandLine.arguments[1]
guard let image = NSImage(contentsOfFile: path),
      let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
    FileHandle.standardError.write("Bild konnte nicht gelesen werden: \(path)\n".data(using: .utf8)!)
    exit(2)
}
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["de-DE", "en-US"]
request.usesLanguageCorrection = true
let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
do {
    try handler.perform([request])
} catch {
    FileHandle.standardError.write("Texterkennung fehlgeschlagen: \(error)\n".data(using: .utf8)!)
    exit(3)
}
for observation in request.results ?? [] {
    if let candidate = observation.topCandidates(1).first {
        print(candidate.string)
    }
}
"#;

fn swift_available() -> bool {
    Command::new("swift")
        .arg("--version")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|status| status.success())
        .unwrap_or(false)
}

pub fn recognize_text(image_path: &str) -> Result<String, String> {
    let path = std::path::Path::new(image_path);
    if !path.is_file() {
        return Err("Die Bilddatei wurde nicht gefunden.".to_string());
    }
    if !cfg!(target_os = "macos") {
        return Err(
            "Foto-/OCR-Import wird derzeit nur auf macOS (Apple Vision) unterstützt.".to_string(),
        );
    }
    if !swift_available() {
        return Err(
            "Für die Texterkennung wird das macOS-Werkzeug „swift“ benötigt (Xcode Command Line Tools)."
                .to_string(),
        );
    }

    let mut child = Command::new("swift")
        .arg("-")
        .arg(image_path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("Texterkennung konnte nicht gestartet werden: {error}"))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(VISION_SCRIPT.as_bytes())
            .map_err(|error| format!("Texterkennung konnte nicht gestartet werden: {error}"))?;
    }
    let output = child
        .wait_with_output()
        .map_err(|error| format!("Texterkennung fehlgeschlagen: {error}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "Texterkennung fehlgeschlagen: {}",
            stderr.trim().chars().take(300).collect::<String>()
        ));
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_missing_images() {
        assert!(recognize_text("/definitely/missing/image.png").is_err());
    }

    #[test]
    fn recognizes_text_from_generated_image_on_macos() {
        if !cfg!(target_os = "macos") || !swift_available() {
            return;
        }
        let directory = tempfile::tempdir().unwrap();
        let image_path = directory.path().join("ocr-test.png");
        let generator = r#"
import AppKit
let output = CommandLine.arguments[1]
let size = NSSize(width: 900, height: 220)
let image = NSImage(size: size)
image.lockFocus()
NSColor.white.setFill()
NSRect(origin: .zero, size: size).fill()
let attributes: [NSAttributedString.Key: Any] = [
    .font: NSFont.systemFont(ofSize: 64),
    .foregroundColor: NSColor.black
]
("OpenStudy OCR Test" as NSString).draw(at: NSPoint(x: 40, y: 70), withAttributes: attributes)
image.unlockFocus()
let tiff = image.tiffRepresentation!
let rep = NSBitmapImageRep(data: tiff)!
let png = rep.representation(using: .png, properties: [:])!
try! png.write(to: URL(fileURLWithPath: output))
"#;
        let mut child = Command::new("swift")
            .arg("-")
            .arg(&image_path)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        child
            .stdin
            .take()
            .unwrap()
            .write_all(generator.as_bytes())
            .unwrap();
        let generated = child.wait_with_output().unwrap();
        assert!(
            generated.status.success(),
            "generator failed: {}",
            String::from_utf8_lossy(&generated.stderr)
        );

        let text = recognize_text(image_path.to_str().unwrap()).unwrap();
        assert!(
            text.to_lowercase().contains("openstudy"),
            "unexpected OCR result: {text:?}"
        );
    }
}
