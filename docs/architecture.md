# Architektur

## Überblick

```
┌─────────────────────────────────────────────────────────────┐
│ React-Oberfläche (WebView)                                  │
│  Seiten · Komponenten · i18n · Theme-Tokens                 │
└───────────────────────────┬─────────────────────────────────┘
                            │ Tauri invoke / events
┌───────────────────────────▼─────────────────────────────────┐
│ Rust-Kern (src-tauri)                                       │
│  commands/  notes · files · search · pdf · study · export   │
│  core/      Parser · Index · Backup · Migrationen           │
│  storage/   Dateisystem · SQLite (FTS5)                     │
└───────────────────────────┬─────────────────────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────┐
│ Datenordner des Nutzers                                     │
│  Markdown · PDFs · annotationen.json · .openstudy/index.db  │
└─────────────────────────────────────────────────────────────┘
```

## Verantwortlichkeiten

| Schicht | Aufgabe | Darf nicht |
| --- | --- | --- |
| React | Darstellung, Eingabe, Navigation, i18n, Theme | Direkt Dateien schreiben |
| Tauri-Commands | Validierung, Orchestrierung, Fehlercodes | UI-Logik enthalten |
| Rust-Kern | Dateiformat, Index, Suche, Backup, PDF-Metadaten | Netzwerkzugriff ohne Feature |
| Datenordner | Quelle der Wahrheit | Von der App abhängig sein |

## Grundentscheidungen

### Dateien sind die Wahrheit

Notizen liegen als Markdown im Datenordner. SQLite hält nur einen Index für Suche, Verknüpfungen und Kartenstatus. Geht der Index verloren, wird er aus den Dateien neu aufgebaut. Das schützt vor Datenverlust und macht die Inhalte portabel.

### Ein Schreiber

Nur der Rust-Kern schreibt in den Datenordner. Die Oberfläche ruft Commands auf und wartet auf das Ergebnis. So gibt es keine konkurrierenden Schreibvorgänge und keine halben Dateien.

### Atomare Schreibvorgänge

Jede Änderung wird in eine temporäre Datei geschrieben und anschließend umbenannt. Vor Überschreiben wird eine Kopie im Backup-Ordner abgelegt.

### Externe Änderungen

Ein Datei-Watcher meldet Änderungen von außen (Obsidian, VS Code, Git). Betroffene Dateien werden neu eingelesen und der Index aktualisiert. Konflikte werden erkannt, nicht still überschrieben.

## Geplante Module

| Modul | Inhalt |
| --- | --- |
| `notes` | Anlegen, Lesen, Aktualisieren, Verschieben, Löschen, Papierkorb |
| `courses` | Studiengänge, Semester, Kurse, Vorlesungen, Reihenfolge |
| `search` | FTS5-Index, Snippets, Filter nach Kurs und Tag |
| `pdf` | Import, Metadaten, Seitenrenderer, Annotationen, Handschrift |
| `study` | Karten, FSRS-Planung, Sitzungen, Statistik |
| `tasks` | Aufgaben aus `aufgaben.md`, Fälligkeiten, Umschalten |
| `bibliography` | `literatur.json`, manuelle Einträge, BibTeX-Import |
| `export` | Markdown, PDF, Paket, Import mit Konflikten |
| `trash` | Papierkorb-Index, Wiederherstellen, endgültig löschen |
| `backups` | Sicherungsindex, Rotation, Wiederherstellen, Workspace-Export |
| `watcher` | Dateisystem-Ereignisse, Debounce, Konflikthinweis |
| `settings` | Datenordner, Themes, Sprache, Backup-Intervall |
| `git` | Status, Initialisieren, Remote, Commit, Pull, Push (in der App) |
| `ai` | Optionale lokale Kartenvorschläge über Ollama-kompatible localhost-Dienste |
| `sync` | Verschlüsselter WebDAV-Snapshot-Sync mit Konflikterkennung |
| `ocr` | Foto-/Scan-Texterkennung (macOS Vision) |

## Datenfluss beim Speichern

1. Die Oberfläche sendet den neuen Inhalt mit einer Revisionsnummer.
2. Der Rust-Kern prüft Pfad, Rechte und Revisionsnummer.
3. Bei Abweichung: Konflikt zurückgeben, nichts überschreiben.
4. Inhalt normalisieren (Zeilenenden, Frontmatter) und validieren.
5. Temporäre Datei schreiben, `fsync`, umbenennen.
6. Backup anlegen, Index aktualisieren.
7. Neue Revision und Metadaten an die Oberfläche zurückgeben.

## Sicherheit

- Tauri-Capabilities bleiben minimal; jede Berechtigung braucht einen konkreten Anlass.
- Pfade werden gegen den Datenordner geprüft (kein Ausbruch über `..` oder Symlinks).
- Markdown wird als Text gerendert; kein eingebettetes HTML aus Notizen, keine Skriptausführung.
- PDFs werden über pdf.js im WebView gerendert, nicht über externe Programme.
- Keine Telemetrie, keine Netzwerkaufrufe im Standardbetrieb.
- Optionale lokale KI (`src-tauri/src/ai.rs`) spricht ausschließlich per HTTP mit `localhost`/`127.0.0.1` und ist standardmäßig deaktiviert; jede Aktion wird einzeln ausgelöst.
- Optionaler WebDAV-Sync (`src-tauri/src/sync.rs`) überträgt ausschließlich ein verschlüsseltes Snapshot-Paket (AES-256-CBC, PBKDF2); Zugangsdaten und Passphrase werden nicht gespeichert.
- Foto-/OCR-Import (`src-tauri/src/ocr.rs`) nutzt auf macOS Apple Vision; das Bild bleibt lokal.
- Eine CSP wird spätestens zu Phase 1 aktiviert (aktuell noch `null` aus dem Tauri-Template).

## Performance

- Große Notizlisten und PDF-Seiten werden virtualisiert.
- Der Index wird inkrementell aktualisiert, nicht bei jeder Änderung neu gebaut.
- Suche läuft über FTS5 statt über Dateiscans.
- PDF-Seiten werden nur im sichtbaren Bereich gerendert.

## Internationalisierung

- UI-Texte ausschließlich in `src/i18n/de.json` und `src/i18n/en.json`.
- Keine zusammengesetzten Sätze aus Fragmenten; ganze Sätze mit Interpolation.
- Datums- und Zahlenformate über `Intl`.
- Dateiformate und Code bleiben englisch.

## Tests

| Ebene | Werkzeug | Schwerpunkt |
| --- | --- | --- |
| Frontend-Unit | Vitest | Parser, Formatierung, Hooks |
| Komponenten | Testing Library | Editor, Karten, Einstellungen |
| E2E | Playwright | Anlegen, Suchen, Exportieren, Neustart |
| Rust | `cargo test` | Dateiformat, Index, Konflikte, Backup |
| Fixtures | Beispiel-Vault | reproduzierbare Daten für alle Tests |

Jeder Test, der Dateien anfasst, arbeitet in einem temporären Ordner und räumt selbst auf.

## Veröffentlichung

- CI prüft Typen, Frontend-Build, Rust-Format und `cargo check`.
- Release-Workflow baut Bundles für macOS, Windows und Linux.
- Signierung und Notarisierung für macOS folgen vor 1.0.

## Architekturentscheidungen

- [ADR-0001: Tauri 2 + React statt Electron](adr/0001-tauri-react.md)
- [ADR-0002: CSS-Tokens mit Tailwind statt Komponentenbibliothek](adr/0002-css-tokens-tailwind.md)
- [ADR-0003: Dateien als Quelle der Wahrheit](adr/0003-dateien-als-quelle.md)
