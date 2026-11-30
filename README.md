# OpenStudy

**Notizen, Skripte und Karteikarten für Studierende – lokal, offen, als Markdown.**

[![Status](https://img.shields.io/badge/status-phase%200%20·%20foundation-206a4f)](docs/roadmap.md)
[![License](https://img.shields.io/badge/license-GPL--3.0--or--later-206a4f)](LICENSE)
[![Tauri](https://img.shields.io/badge/Tauri-2-24c8db)](https://tauri.app)
[![React](https://img.shields.io/badge/React-19-61dafb)](https://react.dev)

OpenStudy bündelt das, was im Studium sonst über Notiz-Apps, PDF-Reader, Karteikarten-Tools und Chats verteilt ist: Vorlesungsnotizen, annotierte Skripte und Karteikarten an einem Ort. Ohne Konto, ohne Cloud-Zwang. Alle Inhalte liegen als offene Markdown-Dateien auf der eigenen Festplatte und bleiben auch ohne OpenStudy lesbar.

> **Status: Phase 1 – Notizen (in Arbeit).** Semester, Kurse und Vorlesungen anlegen, Notizen im WYSIWYG-Editor schreiben, durchsuchen und im Papierkorb ablegen funktioniert bereits lokal. PDFs, Karteikarten und Export folgen in den nächsten Phasen. Details in der [Roadmap](docs/roadmap.md).

![OpenStudy – Notiz im WYSIWYG-Editor](docs/assets/openstudy-notes.png)

## Warum OpenStudy?

- **Wiederfinden statt suchen.** Semester, Kurse und Vorlesungen sind fest strukturiert, dazu Tags und Volltextsuche.
- **Skripte bleiben Skripte.** PDFs werden gelesen und annotiert, aber nie verändert. Markierungen liegen daneben.
- **Lernen aus dem eigenen Stoff.** Aus Markierungen entstehen Karteikarten mit Spaced Repetition.
- **Teilen ohne Plattform.** Export als Paket oder PDF, Versand per WhatsApp, Mail oder Git – ohne Konto.
- **Deine Daten gehören dir.** Markdown und offene Formate statt proprietärer Datenbank, jederzeit mit Obsidian, VS Code oder Git nutzbar.

## Funktionsumfang

| Phase | Funktion | Status |
| --- | --- | --- |
| 0 | Fundament: Tauri, React, drei Themes, Deutsch/Englisch, CI | **fertig** |
| 1 | Notizen: Semester › Kurs › Vorlesung, WYSIWYG, Tags, Suche, Papierkorb | **in Arbeit** |
| 2 | Skripte: PDF-Import, Reader, Textmarker, Kommentare | geplant |
| 3 | Lernen: Karteikarten aus Markierungen, FSRS, Statistik | geplant |
| 4 | Teilen: Export/Import, PDF-Export, Versand, Git-Kompatibilität | geplant |
| 5 | Feinschliff: Handschrift, Aufgaben & Deadlines, Literaturverwaltung | geplant |

## Technik

| Baustein | Wahl |
| --- | --- |
| App-Framework | [Tauri 2](https://tauri.app) (Rust) |
| Oberfläche | React 19, TypeScript, Vite |
| Styles | Tailwind CSS 4 + eigene CSS-Variablen für Themes |
| Sprachen | i18next (Deutsch, Englisch) |
| Daten | Markdown-Dateien + SQLite-Index (FTS5) |
| Lizenz | GPL-3.0-or-later |

## Entwicklung

Voraussetzungen:

- Node.js ≥ 22 und pnpm
- Rust (stable) über [rustup](https://rustup.rs)
- macOS: Xcode Command Line Tools · Windows: WebView2 · Linux: WebKitGTK

```bash
pnpm install
pnpm tauri dev      # App im Entwicklungsmodus starten
pnpm check          # TypeScript prüfen
pnpm build          # Frontend bauen
```

Der Rust-Teil lässt sich separat prüfen:

```bash
cargo check --manifest-path src-tauri/Cargo.toml
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
```

Mehr dazu in [CONTRIBUTING.md](CONTRIBUTING.md).

## Projektstruktur

```
OpenStudy/
├── docs/                 Vision, Roadmap, Architektur, Datenformat, ADRs
├── design/               Wireframes und Theme-Entwürfe
├── src/                  React-Oberfläche
│   ├── components/       App-Shell und Seiten
│   ├── i18n/             de.json, en.json
│   └── lib/              Theme, Sprache, App-Infos
├── src-tauri/            Rust-Kern und Tauri-Konfiguration
├── tests/                End-to-End-Tests (folgt)
└── .github/              Issues, PR-Vorlage, CI
```

## Datenformat

OpenStudy speichert Inhalte als Ordner mit Markdown-Dateien:

```
OpenStudy/
└── 2026-WS/
    └── lineare-algebra/
        ├── kurs.md
        └── vorlesungen/
            └── 01-vektoren/
                ├── notiz.md
                └── skript.pdf
```

Das vollständige Format inklusive Frontmatter und Annotationen steht in [docs/data-format.md](docs/data-format.md).

## Mitmachen

OpenStudy ist ein Gemeinschaftsprojekt. Ideen, Fehlerberichte und Pull Requests sind willkommen – auch kleine. Wie du startest, steht in [CONTRIBUTING.md](CONTRIBUTING.md); der Umgang miteinander in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

Besonders gesucht: Feedback von Studierenden, UI/UX, PDF-Expertise, Übersetzungen und Tests.

## Lizenz

OpenStudy steht unter der [GNU General Public License v3.0 oder später](LICENSE). Beiträge werden unter derselben Lizenz eingebracht.

---

## English summary

OpenStudy is a local-first desktop app for students: lecture notes, annotated PDF scripts and flashcards in one place. Notes are stored as plain Markdown files that stay readable without the app. Built with Tauri 2, React 19 and TypeScript, bilingual (German/English), licensed under GPL-3.0-or-later. The project is in phase 0 (foundation); features arrive step by step – see the [roadmap](docs/roadmap.md).
