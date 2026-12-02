# Roadmap

Jede Phase ist für sich benutzbar. Statt Monaten ohne Ergebnis gibt es nach jeder Etappe eine Version, die im Alltag funktioniert.

| Version | Phase | Inhalt | Status |
| --- | --- | --- | --- |
| 0.1 | 0 | Fundament | fertig |
| 0.2 | 1 | Notizen | fertig |
| 0.3 | 1.5 | Persönliche Notizen | fertig |
| 0.4 | 2 | Skripte | fertig |
| 0.5 | 3 | Lernen | fertig |
| 0.6 | 4 | Teilen | fertig |
| 1.0 | 5 | Feinschliff | fertig |
| 1.1 | 5.5 | Studiengänge & Sortierung | fertig |
| 1.2 | 5.6 | Bearbeiten & Löschen | fertig |
| 1.3 | 6 | Daten & Ordnung | fertig |
| 1.4 | 7 | Schreiben & PDF | fertig |
| 1.5 | Release | Feinschliff & Release | fertig |

## Phase 0 – Fundament (0.1) · fertig

- [x] Tauri 2 + React 19 + TypeScript aufsetzen
- [x] App-Shell mit Sidebar, Startseite, Roadmap und Einstellungen
- [x] Drei Themes: hell, dunkel, farbig
- [x] Deutsch/Englisch über i18next
- [x] Rust-Befehl `app_info`
- [x] Dokumentation, Issue-Vorlagen, CI
- [x] GPL-3.0-Lizenz

## Phase 1 – Notizen (0.2) · fertig

**Ziel:** Ein Semester Notizen schreiben, wiederfinden und ohne Datenverlust neu starten.

- [x] Datenordner beim ersten Start wählen (Standard `~/Documents/OpenStudy`)
- [x] Semester, Kurs und Vorlesung anlegen, umbenennen, löschen
- [x] Dateiformat schreiben und lesen (`semester.md`, `kurs.md`, `notiz.md`)
- [x] WYSIWYG-Editor mit Markdown-Serialisierung
- [x] Formatierung: Überschriften, Listen, Aufgaben, Zitate, Code
- [x] Formeln (KaTeX)
- [x] Autosave mit atomarem Schreiben und Backup
- [x] Tags
- [x] Verknüpfungen zwischen Notizen inklusive Backlinks
- [x] Volltextsuche über SQLite FTS5
- [x] Kursbaum in der Sidebar aus echten Daten
- [x] Datei-Watcher: externe Änderungen werden automatisch übernommen
- [x] Papierkorb statt endgültigem Löschen
- [x] Tests: Parser/Serializer, Index-Neuaufbau, Suche, Papierkorb, Pfadsicherheit
- [ ] E2E-Test „Notiz anlegen und wiederfinden“ (Nacharbeit)

## Phase 1.5 – Persönliche Notizen (0.3) · fertig

**Ziel:** OpenStudy auch für Alltag, Ideen und Projekte nutzen – ohne die Studienstruktur zu verwässern.

- [x] Zweiter Bereich `persoenlich/` mit Notizbüchern und freien Notizen
- [x] Notizbuch-Metadaten (`notizbuch.md`) und gemeinsames Notizformat
- [x] Migration alter Semester nach `studium/`
- [x] Sidebar mit getrennten Gruppen „Studium“ und „Persönlich“
- [x] Journal-Schnellzugriff „Heute“ pro Notizbuch
- [x] Gemeinsame Suche, Tags, Papierkorb und Links über beide Bereiche
- [x] Tests: Migration, Notizbücher, Tagesnotizen

## Phase 2 – Skripte (0.4) · fertig

**Ziel:** PDFs lesen und annotieren, ohne die Originaldatei anzutasten.

- [x] PDF in eine Vorlesung importieren (Kopie in den Datenordner)
- [x] Reader mit Zoom, Seitenleiste, Sprung zu Seite
- [x] Textmarkierungen mit Farben und Texterkennung
- [x] Kommentare an Markierungen
- [x] Annotationen als `annotationen.json` neben der PDF
- [x] Handschrift mit Stift, Radierer und gespeicherten Strichen
- [x] Markierung → Notiz und Markierung → Karteikarte
- [x] Sprung zwischen Notiz und PDF-Seite
- [x] Große PDFs flüssig darstellen (seitenweises Rendern)
- [x] Tests: Annotationen überstehen Neustart und Neuaufbau

## Phase 3 – Lernen (0.5) · fertig

**Ziel:** Aus dem eigenen Stoff lernen, ohne Karten doppelt zu pflegen.

- [x] Karte manuell aus einer Notiz oder Auswahl erstellen
- [x] Automatische Vorschläge aus Überschriften und fettem Text
- [x] Vorschläge prüfen, bearbeiten, übernehmen
- [x] Lernmodus mit FSRS (Spaced Repetition)
- [x] Fällige Karten pro Kurs und gesamt
- [x] Statistik: Anzahl Karten, fällige Karten, Wiederholungen pro Karte
- [x] Karten löschen
- [ ] Karten umhängen und pausieren (Nacharbeit)
- [ ] Verlaufsstatistik mit Trefferquote und Lernstreak (Nacharbeit)
- [x] Tests: FSRS-Zustand, Karten anlegen, bewerten, löschen

## Phase 4 – Teilen (0.6) · fertig

**Ziel:** Notizen weitergeben, ohne Konto und ohne Cloud.

- [x] Export einer Notiz als Markdown
- [x] Export einer Notiz als PDF
- [x] Export eines Kurses oder Notizbuchs als OpenStudy-Paket (ZIP)
- [x] Import mit Manifest-Prüfung und Konfliktvermeidung
- [x] „Im Finder zeigen“ für den Versand per WhatsApp und Mail
- [x] Git-Kompatibilität: Datenordner als normales Repository nutzbar
- [ ] Git-Befehle direkt in der App (Nacharbeit)
- [x] Tests: Export → Import auf leerem Datenordner

## Phase 5 – Feinschliff (1.0) · fertig

- [x] Handschrift auf PDFs (Stift, Radierer, Zoom)
- [x] Aufgaben und Abgabetermine pro Kurs oder Notizbuch
- [x] Globale Aufgabenansicht mit Fälligkeiten
- [x] Literaturverwaltung mit manuellen Einträgen und BibTeX-Import
- [x] Onboarding über Startseite und leere Zustände
- [x] Barrierefreiheit: Tastaturnavigation, Fokusringe, reduzierte Bewegung
- [x] Installer für macOS (App und DMG)
- [x] Fehlermeldungen und Wiederherstellung nach Abstürzen (Backups, Konflikte)
- [ ] Signierung und Notarisierung für macOS (Nacharbeit)
- [ ] Installer für Windows und Linux bauen und prüfen (Nacharbeit)

## Studiengänge & Sortierung (1.1) · fertig

- [x] Studiengänge als obere Ebene mit Abschluss, Startjahr und Farbe
- [x] Semester anlegen mit WiSe/SoSe, Jahr und optionalem Fachsemester
- [x] Automatische Titel, Slugs und Zeiträume
- [x] Migration alter Semester in den Studiengang „Mein Studium“
- [x] Drag & Drop und Reihenfolge-Dialog für Studiengänge und Semester
- [x] Studiengang in Notiz-Metadaten, Suche, Karten, Aufgaben und Exporten
- [x] Tests: Migration, Sortierung, Semester-Metadaten

## Bearbeiten & Löschen (1.2) · fertig

- [x] Studiengang bearbeiten: Titel, Abschluss, Startjahr
- [x] Semester bearbeiten: WiSe/SoSe, Jahr, Fachsemester
- [x] Titel und Zeitraum werden automatisch neu berechnet
- [x] Löschen mit Bestätigung und Papierkorb
- [x] Aktions-Icons in der Sidebar
- [x] Tests: Update und Löschen

## Daten & Ordnung (1.3) · fertig

- [x] Papierkorb-Index mit Wiederherstellen und endgültigem Löschen
- [x] Sichtbare Sicherungen mit Wiederherstellung und 20 pro Datei
- [x] Workspace-Backup als ZIP und Wiederherstellung in einen neuen Ordner
- [x] Suche mit Tags und Filtern nach Studiengang, Semester und Kurs
- [x] Kurse und Notizbücher bearbeiten
- [x] Kurse und Vorlesungen per Drag & Drop und Dialog sortieren
- [x] Tests: Papierkorb, Backups, Restore, Filter, Sortierung

## Schreiben & PDF (1.4) · fertig

- [x] Tabellen einfügen und Zeilen oder Spalten bearbeiten
- [x] Bilder einfügen, verkleinern und in `bilder/` speichern
- [x] Wikilinks `[[Titel]]` beim Tippen und Laden auflösen
- [x] Text im PDF mit der Maus auswählen
- [x] Auswahl als farbige Markierung mit Kommentar speichern
- [x] Text kopieren oder Auswahl verwerfen, ohne zu markieren
- [x] PDF mit Markierungen exportieren
- [x] Tests: Exportdateien schreiben, Bilder lesen und prüfen
- [x] Fix: Speichervorgang überschreibt keine neu geöffnete Notiz

## Feinschliff & Release (1.5) · fertig

- [x] Notizen samt PDFs, Bildern und Karten zwischen Kursen verschieben
- [x] Notizen zwischen Notizbüchern verschieben
- [x] Interne Links beim Verschieben automatisch anpassen
- [x] Ungespeicherte Änderungen vor dem Verschieben sichern
- [x] PDF-Kommentare als Anhang exportieren
- [x] Feste Playwright-UI-Tests (`pnpm test:ui`)
- [x] 34 Rust-Tests inklusive Verschieben und Link-Update
- [ ] macOS-Signierung mit Developer ID (Zertifikat fehlt)
- [x] Release-Build 1.5.0

## Bekannte Nacharbeiten

- E2E-Tests für Anlegen, Löschen und Suche ergänzen
- Git-Aktionen innerhalb der App
- Karten umhängen, pausieren und Verlaufsstatistik
- Literatur mit Notizen verknüpfen und Zitationsformat einfügen
- macOS-Signierung, Windows- und Linux-Installer

## Nach 1.0

- Mobile Begleit-App (Lesen, Wiederholen)
- Optionaler, verschlüsselter Sync
- Lerngruppen und Kommentare
- Weitere Exportformate (DOCX, HTML)

## Definition of Done

Eine Aufgabe gilt als erledigt, wenn:

1. die Funktion auf macOS funktioniert,
2. die Dateien im dokumentierten Format vorliegen,
3. deutsche und englische Texte vorhanden sind,
4. Tests den Kernfall abdecken,
5. die Dokumentation aktualisiert ist,
6. `pnpm check`, `pnpm build` und `cargo check` sauber laufen.
