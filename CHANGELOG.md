# Changelog

Alle nennenswerten Änderungen an OpenStudy. Format angelehnt an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionierung nach [Semantic Versioning](https://semver.org/lang/de/).

## [Unreleased]

## [2.3.0] – 2026-12-24

### Hinzugefügt

- Foto-/OCR-Import im Notiz-Editor: Bild wählen, Text über Apple Vision (macOS) erkennen und als Absätze in die Notiz einfügen
- Verschlüsselter WebDAV-Snapshot-Sync (Nextcloud/ownCloud/self-hosted): AES-256-CBC mit PBKDF2 über OpenSSL, Upload/Download per HTTPS-fähigem curl
- Sync-Status mit Hash-Vergleich, Erkennung lokaler und entfernter Änderungen sowie Konflikt-Warnung vor dem Überschreiben
- Passwörter und Passphrase bleiben nur im Fenster; Zielordner-Wiederherstellung über den bestehenden Backup-Restore

## [2.2.0] – 2026-12-24

### Hinzugefügt

- Optionale lokale KI-Helfer (standardmäßig aus): Kartenvorschläge über einen Ollama-kompatiblen Dienst auf `localhost`/`127.0.0.1`
- Einstellungen für lokale KI (Adresse, Modell), gespeichert unter `openstudy.ai.config` in der lokalen WebView
- KI-Vorschläge im Karten-Dialog mit ausdrücklicher Bestätigung pro Aktion; nur lokale Adressen werden akzeptiert, alle Funktionen bleiben ohne KI nutzbar

## [2.1.0] – 2026-12-24

### Hinzugefügt

- Git-Versionierung in den Einstellungen: Repository initialisieren, Remote setzen, committen, pullen, pushen und Status anzeigen
- Automatischer Ausschluss von `.openstudy/` in `.git/info/exclude` beim Initialisieren
- macOS-App- und DMG-Bundle (Debug/Ad-hoc) erfolgreich gebaut

### Offen

- Signierung/Notarisierung mit Developer ID (benötigt Apple-Developer-Zugang)
- Mobile Begleit-App und verschlüsselter Cloud-Sync (benötigen Mobile-SDK bzw. Sync-Dienst)
- Windows-/Linux-Bundles (im CI-Release-Workflow vorgesehen, lokal auf macOS nicht baubar)

## [2.0.0] – 2026-12-24

### Hinzugefügt

- Schnellerfassung (⌘/Ctrl+⇧+N und Plus neben der Suche) sammelt Kurznotizen in `persoenlich/schnellerfassung/`
- Stundenplan (`stundenplan.json`, `openstudy/timetable@1`) mit Formular, Wochenansicht und Anzeige der heutigen Stunden auf „Heute“
- Optionale Notenübersicht (`noten.json`, `openstudy/grades@1`) mit Gewichtung, Punkte-Umrechnung, gewichtetem Schnitt und Löschen
- Anki-Import (`.apkg`) als Karteikarten mit HTML-Bereinigung und Duplikatprüfung
- Import von Obsidian-/Markdown-Ordnern als Lektionen eines Kurses

## [1.9.0] – 2026-12-24

### Hinzugefügt

- Lernziele (`## Lernziele` mit Ankreuzpunkten) und Abdeckungsansicht pro Fach/Kurs (abgedeckt, gemeistert, fällig)
- Aufgaben mit Priorität, Tags und optionaler Notiz-Verknüpfung (rückwärtskompatibles Format in `aufgaben.md`)
- Quiz aus Notiz: Lückentext- und Kurzantwortfragen aus Überschriften und fett markierten Begriffen mit Selbsteinschätzung
- Formelvorschläge aus `$$ … $$`-Blöcken und Vokabel-Import aus CSV/TSV als getippte, umkehrbare Karten
- Seite „Fortschritt“ mit Lernzielen, Quiz und Vokabel-Import

## [1.8.0] – 2026-12-24

### Hinzugefügt

- „Heute“-Dashboard als Startansicht: fällige Karten mit Zeitbedarf, offene/überfällige Aufgaben, nächste Termine, zuletzt bearbeitete Notizen
- Termine und Klausuren (`termine.json`, `openstudy/events@1`) mit Monatskalender
- Lernplaner: berechnet aus Klausurdatum und Kartenstand das tägliche Lernpensum
- ICS-Export und -Import für Apple/Google Kalender

## [1.7.0] – 2026-12-24

### Hinzugefügt

- Kartentypen: Lückentext (Cloze), Bildverdeckung, getippte Antwort und umgekehrte Abfrage (`openstudy/cards@2`)
- Bewertungshistorie pro Karte (bis 200 Einträge), Rückgängig-Funktion und Pausieren von Karten
- Karten verschieben, Kartenqualitäts-Hinweise und erweiterte Kartenvorschläge (Tabellen, Listenpaare, ohne Duplikate)
- Lernstatistik mit Trefferquote, Lernstreak, Verlauf und 7-Tage-Prognose
- Fehlerheft und Prüfungsmodus mit Zeitlimit und Auswertung
- Tastaturkürzel im Lernmodus (Leertaste, 1–4)

## [1.6.0] – 2026-12-24

### Hinzugefügt

- Dritter Bereich `schule/` mit Schulprofil (Schulform, Abschluss), Halbjahren, Fächern (Grund-/Leistungskurs, Wochenstunden) und Lektionen
- Fachvorlagen beim Anlegen einer Lektion (Mathematik, Sprache, Naturwissenschaften, Informatik)
- Schulbereich in Sidebar, Dialogen, Suche, Aufgaben, Karteikarten, Verschieben und Paket-Export/-Import
- Automatische Zeiträume und Titel für Halbjahre (`1. Halbjahr 2026/27`, `2. Halbjahr 2026/27`)

## [1.5.0] – 2026-12-02

### Hinzugefügt

- Notizen zwischen Kursen verschieben; PDFs, Bilder und Karten wandern mit
- Notizen zwischen Notizbüchern verschieben; Bilder werden mitgenommen
- Interne Links werden beim Verschieben automatisch angepasst
- PDF-Kommentare erscheinen beim Export als eigener Anhang
- Feste UI-Tests mit Playwright für Tabelle, Bild, Wikilink, Verschieben, Textauswahl und PDF-Export
- 34 Rust-Tests inklusive Verschieben, Link-Update und Bildübernahme

### Geändert

- Release-Version 1.5.0, Sidebar und Dokumentation aktualisiert

### Behoben

- Ungespeicherte Änderungen werden vor dem Verschieben geschrieben

## [1.4.0] – 2026-12-02

### Hinzugefügt

- Tabellen einfügen und direkt bearbeiten: Zeilen und Spalten ergänzen oder löschen
- Bilder einfügen; große Bilder werden verkleinert und als WebP in `bilder/` neben der Notiz gespeichert
- Wikilinks `[[Titel]]` werden beim Tippen und beim Laden in relative Links umgewandelt
- Text im PDF mit der Maus auswählen, kopieren und per Schaltfläche als Markierung übernehmen
- PDF-Export mit allen Markierungen und handschriftlichen Strichen
- 32 Rust-Tests inklusive Exportdateien, Bildspeichern und Pfadprüfung

### Geändert

- PDF-Reader mit echter Textschicht für Auswahl, Kopieren und Markieren
- Sidebar zeigt Version 1.4

### Behoben

- Ein verspäteter Speichervorgang überschreibt nicht mehr die neu geöffnete Notiz
- Klicks auf interne Links öffnen die Zielnotiz zuverlässig

## [1.3.0] – 2026-12-02

### Hinzugefügt

- Papierkorb mit Index, Wiederherstellen und endgültigem Löschen
- Sichtbare Sicherungen mit Metadaten und Wiederherstellung
- Vollständiges Workspace-Backup als ZIP, Wiederherstellung in einen neuen Ordner
- Suche mit Tags sowie Filtern nach Studiengang, Semester und Kurs
- Kurse bearbeiten: Titel, Dozent, Credits und Farbe
- Notizbücher bearbeiten: Titel und Farbe
- Kurse und Vorlesungen per Drag & Drop und Reihenfolge-Dialog sortieren
- 27 Rust-Tests inklusive Papierkorb, Backups, Workspace-Restore, Suche und Sortierung

### Geändert

- Backup-Layout mit Index und 20 Sicherungen pro Datei
- FTS-Index um Tags, Studiengang, Semester, Kurs und Aktualisierungsdatum erweitert
- Sidebar-Aktionen erscheinen platzsparend beim Hover

## [1.2.0] – 2026-12-02

### Hinzugefügt

- Studiengänge bearbeiten: Titel, Abschluss und Startjahr
- Semester bearbeiten: WiSe/SoSe, Jahr und Fachsemester
- Studiengänge und Semester löschen mit Bestätigung und Papierkorb
- Automatische Aktualisierung von Titel und Zeitraum beim Bearbeiten
- Aktions-Icons in der Sidebar für Bearbeiten und Löschen
- 22 Rust-Tests inklusive Update und Löschen

## [1.1.0] – 2026-12-01

### Hinzugefügt

- Studiengänge als oberste Ebene: eigene Semester, Abschluss, Startjahr, Farbe und Reihenfolge
- Semester anlegen mit WiSe/SoSe, Jahr und optionalem Fachsemester
- Automatische Semestertitel („WiSe 2026/27“), Slugs und Zeiträume
- Manuelle Sortierung von Studiengängen und Semestern per Drag & Drop
- Dialog „Reihenfolge“ mit Hoch/Runter für Tastaturbedienung
- Migration bestehender Semester in den Studiengang „Mein Studium“
- Studiengang in Notiz-Metadaten, Suche und Export-Kontext

### Geändert

- Pfade für Karten, Aufgaben und Pakete berücksichtigen den Studiengang
- Bestehende ZIP-Pakete ohne Studiengang werden nach „Mein Studium“ importiert
- 21 Rust-Tests inklusive Migration, Sortierung und Semester-Metadaten

## [1.0.0] – 2026-12-01

Erste vollständige Version mit allen geplanten Phasen.

### Hinzugefügt

- PDF-Import, Reader, Zoom, Seitenwechsel und Markierungen mit Kommentaren
- Handschrift auf PDFs mit Stift, Radierer und gespeicherten Strichen
- Karteikarten aus Notizen, Vorschläge aus Überschriften und fettem Text
- Lernen mit FSRS: Fälligkeiten, Bewertungen und Fortschritt
- Export als Markdown, PDF und OpenStudy-Paket (ZIP)
- Import von Paketen mit Konfliktvermeidung
- Aufgaben und Deadlines pro Kurs oder Notizbuch, globale Aufgabenansicht
- Literaturverwaltung mit manuellen Einträgen und BibTeX-Import
- „Im Finder zeigen“ nach Exporten
- Release-Build für macOS als App und DMG

### Geändert

- Start-Bundle lädt den Editor und den PDF-Reader erst bei Bedarf
- Dokumentation und Roadmap auf den Stand 1.0 gebracht

## [0.3.0] – 2026-11-30

### Hinzugefügt

- Persönliche Notizbücher neben dem Studium (`persoenlich/` und `studium/`)
- Migration bestehender Semester in den Ordner `studium/`
- Journal-Schnellzugriff „Heute“ pro Notizbuch
- Formeln mit KaTeX, inklusive Markdown-Roundtrip für `$…$` und `$$…$$`
- Interne Links zwischen Notizen mit Auswahl-Dialog und Backlink-Panel
- Datei-Watcher: externe Änderungen aktualisieren Baum und Konfliktanzeige
- Suchindex für persönliche Notizen und Metadaten-Filter
- 15 Rust-Tests für Format, Index, Links, Watcher-Grundlagen, Migration und Notizbücher

### Geändert

- App-Tagline und Dokumentation auf „Studium und Alltag“ erweitert
- Notiz-Metadaten um `area` und `notebook` ergänzt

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

[Unreleased]: https://github.com/AlexanderB04/openstudy/compare/v2.3.0...HEAD
[2.3.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v2.3.0
[2.2.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v2.2.0
[2.1.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v2.1.0
[2.0.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v2.0.0
[1.9.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v1.9.0
[1.8.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v1.8.0
[1.7.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v1.7.0
[1.6.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v1.6.0
[1.5.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v1.5.0
[1.4.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v1.4.0
[1.3.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v1.3.0
[1.2.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v1.2.0
[1.1.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v1.1.0
[1.0.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v1.0.0
[0.3.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v0.3.0
[0.2.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v0.2.0
[0.1.0]: https://github.com/AlexanderB04/openstudy/releases/tag/v0.1.0
