# Changelog

Alle nennenswerten Änderungen an OpenStudy. Format angelehnt an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionierung nach [Semantic Versioning](https://semver.org/lang/de/).

## [Unreleased]

## [0.2.0] – 2026-11-30

### Hinzugefügt

- Datenordner mit Standard `~/Documents/OpenStudy`, wählbar über die Einstellungen
- Dateiformat: `semester.md`, `kurs.md` und `notiz.md` mit YAML-Frontmatter
- Semester, Kurse und Vorlesungen anlegen, umbenennen und in den Papierkorb verschieben
- WYSIWYG-Editor auf Basis von Tiptap mit Markdown als Speicherformat
- Formatierung: Überschriften, Listen, Aufgabenlisten, Zitate, Codeblöcke, Links
- Autosave mit atomarem Schreiben und automatischen Sicherungen
- Volltextsuche über SQLite FTS5 mit Trefferhervorhebung
- Echte Kursstruktur in der Sidebar, zuletzt bearbeitete Notizen auf der Startseite
- Papierkorb statt endgültigem Löschen (`.openstudy/trash`)
- Konflikterkennung bei externen Änderungen
- Rust-Tests für Dateiformat, Index, Suche, Papierkorb und Pfadsicherheit

## [0.1.0] – 2026-11-30

### Hinzugefügt

- Tauri-2-Grundgerüst mit React 19 und TypeScript
- App-Shell mit Sidebar, Startseite, Roadmap und Einstellungen
- Drei Themes: hell, dunkel, farbig
- Zweisprachige Oberfläche (Deutsch/Englisch) über i18next
- Rust-Befehl `app_info` für Version und Plattform
- Projekt-Dokumentation: Vision, Roadmap, Architektur, Datenformat, User Stories, ADRs
- GitHub-Vorlagen für Issues und Pull Requests, CI für Frontend und Rust

[Unreleased]: https://github.com/openstudy/openstudy/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/openstudy/openstudy/releases/tag/v0.2.0
[0.1.0]: https://github.com/openstudy/openstudy/releases/tag/v0.1.0
