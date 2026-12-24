# Extern blockierte Punkte

Alles, was ohne Zugangsdaten, Geräte oder fremde Betriebssysteme umsetzbar ist, wurde umgesetzt und getestet. Die folgenden Punkte benötigen etwas, das nur der Nutzer bzw. die Zielumgebung bereitstellen kann.

**Erledigt durch die Release-CI v2.3.0:** Windows- und Linux-Installer werden automatisch bei jedem `v*`-Tag gebaut und veröffentlicht (`.exe`, `.msi`, `.deb`, `.rpm`, `.AppImage`, DMGs). Siehe https://github.com/AlexanderB04/openstudy/releases/tag/v2.3.0.

| Punkt | Was fehlt | Was vorbereitet ist |
| --- | --- | --- |
| macOS-Signierung & Notarisierung | Mitgliedschaft im Apple Developer Program, Developer-ID-Zertifikat, App-Store-Connect-Schlüssel | Bundle-Builds laufen; `docs/signing.md` beschreibt die nötigen Umgebungsvariablen. Aktuell ad-hoc signiert. |
| Mobile Begleit-App (iOS/Android) | Xcode/iOS-SDK bzw. Android-SDK, Gerät/Emulator und Entwicklerkonten | Der Rust-Kern und die Datenformate sind plattformneutral; der gemeinsame Tauri-2-Code ist vorbereitet. |
| Echter WebDAV-Anbieter-Test | Zugangsdaten und Server-URL (z. B. Nextcloud) | Upload/Download/Verschlüsselung/Konflikterkennung sind gegen einen lokalen Mock-WebDAV-Server getestet. Bitte URL, Benutzer und Passphrase für einen Live-Test bereitstellen. |
| Globales OS-Tastenkürzel für Schnellerfassung | Berechtigung für systemweite Shortcuts und das `global-shortcut`-Plugin | In-App funktioniert ⌘/Ctrl+⇧+N bereits; das systemweite Kürzel ist nicht zwingend für die Funktion. |
| OCR auf Windows/Linux | Plattform-Erkennung (Windows OCR / Tesseract) oder zusätzliche Abhängigkeit | macOS-OCR über Apple Vision ist umgesetzt und mit einem generierten Testbild geprüft. |

## Bewusste Grenzen des aktuellen Designs

- WebDAV-Sync ist ein verschlüsselter Snapshot-Abgleich (ZIP-Backup), kein Echtzeit-Sync. Gleichzeitige Änderungen werden als Konflikt erkannt; Hochladen überschreibt das Remote-Paket bewusst nach Bestätigung, Herunterladen stellt in einen neuen Ordner wieder her.
- Notizen bleiben die Quelle der Wahrheit; Git-Sync ergänzt dies dateiweise, WebDAV als verschlüsseltes Gesamtbackup.
- KI-Funktionen sind optional und nur für lokale Adressen freigeschaltet; alle Funktionen bleiben ohne KI nutzbar.
