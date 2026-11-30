# ADR-0001: Tauri 2 + React statt Electron

- **Status:** akzeptiert
- **Datum:** 2026-11-30
- **Entscheider:** Projektstart

## Kontext

OpenStudy soll eine lokale Desktop-App für macOS, Windows und Linux werden. Sie muss PDFs darstellen, große Textmengen flüssig bearbeiten und ohne Server funktionieren. Das Projekt startet klein und soll später von Studierenden mitgestaltet werden.

## Entscheidung

Wir bauen die App mit **Tauri 2** (Rust-Kern) und **React 19 + TypeScript** (Oberfläche).

## Alternativen

| Option | Warum nicht |
| --- | --- |
| Electron + React | Bekannt und schnell startklar, aber sehr groß, hoher Speicherverbrauch und mehr Angriffsfläche durch Node im Renderer |
| Native Swift | Beste macOS-Integration, aber kein Windows/Linux und eine zweite Codebasis |
| Flutter | Eine Codebasis für Desktop und Mobile, aber eigene UI-Sprache und weniger natürliche Web-Integration für PDF und Markdown |

## Konsequenzen

**Positiv**

- Kleine Bundles und niedriger Speicherverbrauch.
- Rust eignet sich für Dateisystem, Index und PDF-Metadaten.
- Bestehende Web-Kenntnisse von Mitwirkenden greifen.
- Klare Trennung zwischen Oberfläche und Rechten über Tauri-Commands.

**Negativ**

- Rust ist eine zusätzliche Sprache im Projekt und erhöht die Einstiegshürde.
- WebView-Unterschiede zwischen Plattformen müssen getestet werden.
- Weniger fertige Bausteine als im Electron-Ökosystem.

**Risiken**

- PDF-Rendering und Handschrift sind im WebView aufwendiger. Deshalb sind beide bewusst späte Phasen.
- Die Rust-Toolchain muss bei allen Mitwirkenden installiert sein. `CONTRIBUTING.md` beschreibt das.
