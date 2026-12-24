# OpenStudy

**Notizen für Schule, Studium und Alltag – lokal, offen, als Markdown.**

[![Release](https://img.shields.io/badge/Release-v2.3.0-206a4f)](https://github.com/AlexanderB04/openstudy/releases/tag/v2.3.0)

[![Status](https://img.shields.io/badge/status-2.3-206a4f)](docs/roadmap.md)
[![License](https://img.shields.io/badge/license-GPL--3.0--or--later-206a4f)](LICENSE)
[![Tauri](https://img.shields.io/badge/Tauri-2-24c8db)](https://tauri.app)
[![React](https://img.shields.io/badge/React-19-61dafb)](https://react.dev)

OpenStudy bündelt Notizen für das Studium und den Alltag an einem Ort: Vorlesungsnotizen, persönliche Notizbücher, annotierte Skripte, Karteikarten und Aufgaben. Ohne Konto, ohne Cloud-Zwang. Alle Inhalte liegen als offene Markdown-Dateien auf der eigenen Festplatte und bleiben auch ohne OpenStudy lesbar.

> **Hinweis:** Dieses Repository ist das lokale Desktop-Projekt von Alexander Belz (Tauri/React). Das ebenfalls auf GitHub zu findende `OpenStudy-dev/OpenStudy` ist ein davon unabhängiges, selbstgehostetes Web-Dashboard.

> **Status: 1.5.** Notizen lassen sich samt PDFs, Bildern und Karten zwischen Kursen oder Notizbüchern verschieben; interne Links werden angepasst. PDF-Exporte enthalten Markierungen, Handschrift und Kommentare. Dazu feste UI-Tests, Papierkorb, Sicherungen, gefilterte Suche, Karteikarten mit FSRS, Aufgaben und Literaturverwaltung. Details in der [Roadmap](docs/roadmap.md).

![OpenStudy – Startseite mit Studium und persönlichen Notizbüchern](docs/assets/openstudy-home.png)

| Skripte annotieren | Handschrift auf PDFs |
| --- | --- |
| ![PDF mit Markierung und Kommentar](docs/assets/openstudy-pdf.png) | ![Handschriftliche Notiz auf einem PDF](docs/assets/openstudy-ink.png) |

| Aufgaben und Deadlines | Karteikarten mit FSRS |
| --- | --- |
| ![Globale Aufgabenansicht](docs/assets/openstudy-tasks.png) | ![Karteikarte beim Lernen](docs/assets/openstudy-card.png) |

| Studiengänge und Semester |
| --- |
| ![Sidebar mit mehreren Studiengängen, Semestern und Fachsemester-Chips](docs/assets/openstudy-programs.png) |

| Papierkorb | Suche mit Filtern |
| --- | --- |
| ![Papierkorb mit Wiederherstellen und Löschen](docs/assets/openstudy-trash.png) | ![Suche mit Studiengang-, Semester-, Kurs- und Tag-Filtern](docs/assets/openstudy-search-filters.png) |

| Tabellen, Bilder und Wikilinks | Text im PDF markieren |
| --- | --- |
| ![Notiz mit Tabelle, eingebettetem Bild und internen Links](docs/assets/openstudy-writing.png) | ![Ausgewählter Text mit Markieren-Schaltfläche im PDF](docs/assets/openstudy-pdf-selection.png) |

| Notiz verschieben |
| --- |
| ![Dialog zum Verschieben einer Notiz in einen anderen Kurs](docs/assets/openstudy-move.png) |

## Warum OpenStudy?

- **Zwei Welten, ein Werkzeug.** Studium mit Semester › Kurs › Vorlesung, persönliche Notizen mit Notizbüchern – getrennt organisiert, gemeinsam durchsucht.
- **Wiederfinden statt suchen.** Klare Struktur, Tags und Volltextsuche über alle Notizen.
- **Formeln und Code, wo sie gebraucht werden.** KaTeX für Mathe und Physik, Codeblöcke für Informatik.
- **Skripte bleiben Skripte.** PDFs werden gelesen und annotiert, aber nie verändert. Markierungen liegen daneben.
- **Lernen aus dem eigenen Stoff.** Aus Markierungen entstehen Karteikarten mit Spaced Repetition.
- **Teilen ohne Plattform.** Export als Paket oder PDF, Versand per WhatsApp, Mail oder Git – ohne Konto.
- **Deine Daten gehören dir.** Markdown und offene Formate statt proprietärer Datenbank, jederzeit mit Obsidian, VS Code oder Git nutzbar.

## Funktionsumfang

| Phase | Funktion | Status |
| --- | --- | --- |
| 0 | Fundament: Tauri, React, drei Themes, Deutsch/Englisch, CI | **fertig** |
| 0.3 | Persönliche Notizen (Phase 1.5): Notizbücher, Journal, Migration, gemeinsame Suche | **fertig** |
| 1 | Notizen: Semester › Kurs › Vorlesung, WYSIWYG, Formeln, Links, Suche, Papierkorb | **fertig** |
| 1.1 | Studiengänge: mehrere Programme, WiSe/SoSe, Fachsemester, Sortierung | **fertig** |
| 1.2 | Studiengänge und Semester bearbeiten und löschen | **fertig** |
| 1.3 | Daten & Ordnung: Papierkorb, Sicherungen, Suchfilter, Kurse sortieren | **fertig** |
| 1.4 | Schreiben & PDF: Tabellen, Bilder, Wikilinks, Textauswahl, PDF-Export | **fertig** |
| 1.5 | Feinschliff & Release: Notizen verschieben, Kommentar-Export, UI-Tests | **fertig** |
| 2 | Skripte: PDF-Import, Reader, Textmarker, Kommentare, Handschrift | **fertig** |
| 3 | Lernen: Karteikarten aus Notizen, FSRS, Statistik | **fertig** |
| 4 | Teilen: Markdown-, PDF- und Paket-Export, Import, Finder | **fertig** |
| 5 | Feinschliff: Aufgaben, Literaturverwaltung, Installer | **fertig** |

## Technik

| Baustein | Wahl |
| --- | --- |
| App-Framework | [Tauri 2](https://tauri.app) (Rust) |
| Oberfläche | React 19, TypeScript, Vite |
| Styles | Tailwind CSS 4 + eigene CSS-Variablen für Themes |
| Sprachen | i18next (Deutsch, Englisch) |
| PDF | pdf.js, KaTeX für Formeln |
| Lernen | FSRS über ts-fsrs |
| Export | ZIP-Pakete und jsPDF |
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
pnpm test:ui        # UI-Tests (benötigt Google Chrome)
```

Der Rust-Teil lässt sich separat prüfen:

```bash
cargo check --manifest-path src-tauri/Cargo.toml
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
```

Mehr dazu in [CONTRIBUTING.md](CONTRIBUTING.md). Extern blockierte Punkte (Signierung, Mobile-SDK, Windows/Linux-Builds) stehen in [docs/blocked.md](docs/blocked.md).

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
├── tests/ui/             Playwright-Tests mit Tauri-Mock
└── .github/              Issues, PR-Vorlage, CI
```

## Datenformat

OpenStudy speichert Inhalte als Ordner mit Markdown-Dateien:

```
OpenStudy/
├── studium/
│   └── bsc-informatik/
│       ├── studiengang.md
│       └── wise-2026-27/
│           ├── semester.md
│           └── lineare-algebra/
│               ├── kurs.md
│               ├── vorlesungen/01-vektoren/notiz.md
│               ├── karten/karten.json
│               └── aufgaben.md
├── persoenlich/
│   └── alltag/
│       ├── notizbuch.md
│       └── einkaufsliste.md
├── literatur.json
└── .openstudy/          Suchindex, Backups, Papierkorb
```

Bestehende Semester aus der alten flachen Struktur werden beim Start automatisch nach `studium/` verschoben.

Das vollständige Format inklusive Frontmatter, Notizbüchern und Annotationen steht in [docs/data-format.md](docs/data-format.md). Sicherungen und Wiederherstellung: [docs/backup.md](docs/backup.md). Signierung: [docs/signing.md](docs/signing.md). Häufige Fragen: [docs/faq.md](docs/faq.md).

## Mitmachen

OpenStudy ist ein Gemeinschaftsprojekt. Ideen, Fehlerberichte und Pull Requests sind willkommen – auch kleine. Wie du startest, steht in [CONTRIBUTING.md](CONTRIBUTING.md); der Umgang miteinander in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

Besonders gesucht: Feedback von Studierenden und Alltagsnutzern, UI/UX, PDF-Expertise, Übersetzungen und Tests.

## Lizenz

OpenStudy steht unter der [GNU General Public License v3.0 oder später](LICENSE). Beiträge werden unter derselben Lizenz eingebracht.

---

## English summary

OpenStudy is a local-first desktop app for notes in studies and everyday life: lecture notes, personal notebooks, annotated PDF scripts, flashcards, tasks and bibliography in one place. Notes are stored as plain Markdown files that stay readable without the app. Built with Tauri 2, React 19 and TypeScript, bilingual (German/English), licensed under GPL-3.0-or-later. Version 1.5 adds note moving with automatic link updates, PDF comment exports and a fixed Playwright UI suite – see the [roadmap](docs/roadmap.md).
