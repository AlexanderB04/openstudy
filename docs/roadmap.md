# Roadmap

Jede Phase ist für sich benutzbar. Statt Monaten ohne Ergebnis gibt es nach jeder Etappe eine Version, die im Alltag funktioniert.

| Version | Phase | Inhalt |
| --- | --- | --- |
| 0.1 | 0 | Fundament |
| 0.2 | 1 | Notizen |
| 0.3 | 1.5 | Persönliche Notizen |
| 0.4 | 2 | Skripte |
| 0.5 | 3 | Lernen |
| 0.6 | 4 | Teilen |
| 1.0 | 5 | Feinschliff |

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

**Fertig, wenn:** Eine Notiz nach einem Neustart unverändert erscheint, die Suche sie findet und die Datei in einem externen Editor lesbar ist.

## Phase 1.5 – Persönliche Notizen (0.3) · fertig

**Ziel:** OpenStudy auch für Alltag, Ideen und Projekte nutzen – ohne die Studienstruktur zu verwässern.

- [x] Zweiter Bereich `persoenlich/` mit Notizbüchern und freien Notizen
- [x] Notizbuch-Metadaten (`notizbuch.md`) und gemeinsames Notizformat
- [x] Migration alter Semester nach `studium/`
- [x] Sidebar mit getrennten Gruppen „Studium“ und „Persönlich“
- [x] Journal-Schnellzugriff „Heute“ pro Notizbuch
- [x] Gemeinsame Suche, Tags, Papierkorb und Links über beide Bereiche
- [x] Tests: Migration, Notizbücher, Tagesnotizen
- [ ] Globale Aufgabenansicht (bleibt in Phase 5)

## Phase 2 – Skripte (0.4)

**Ziel:** PDFs lesen und annotieren, ohne die Originaldatei anzutasten.

- [ ] PDF in eine Vorlesung importieren (Kopie in den Datenordner)
- [ ] Reader mit Zoom, Seitenleiste, Sprung zu Seite
- [ ] Textmarkierungen mit Farben
- [ ] Kommentare an Markierungen
- [ ] Annotationen als `annotationen.json` neben der PDF
- [ ] Markierung → Notiz und Markierung → Karteikarte
- [ ] Sprung zwischen Notiz und PDF-Seite
- [ ] Große PDFs flüssig darstellen (Virtualisierung)
- [ ] Tests: Annotationen überstehen Neustart und Verschieben des Ordners

**Fertig, wenn:** Ein 300-seitiges Skript geöffnet, markiert und nach einem Neustart mit allen Markierungen wieder geöffnet werden kann.

## Phase 3 – Lernen (0.5)

**Ziel:** Aus dem eigenen Stoff lernen, ohne Karten doppelt zu pflegen.

- [ ] Karte manuell aus einer Markierung erstellen
- [ ] Automatische Vorschläge aus Überschriften und Markierungen
- [ ] Vorschläge prüfen, bearbeiten, übernehmen
- [ ] Lernmodus mit FSRS (Spaced Repetition)
- [ ] Fällige Karten pro Kurs und gesamt
- [ ] Statistik: Wiederholungen, Trefferquote, Lernstreak
- [ ] Karten umhängen, pausieren, löschen
- [ ] Tests: FSRS-Planung, Kartenimport

**Fertig, wenn:** Ein Kurs mit 100 Karten über mehrere Tage wiederholbar ist und der Fortschritt nach einem Neustart erhalten bleibt.

## Phase 4 – Teilen (0.6)

**Ziel:** Notizen weitergeben, ohne Konto und ohne Cloud.

- [ ] Export einer Notiz als Markdown und PDF
- [ ] Export eines Kurses als OpenStudy-Paket (ZIP mit Manifest)
- [ ] Import mit Vorschau und Konfliktbehandlung
- [ ] „Im Finder/Explorer zeigen“ für den Versand per WhatsApp und Mail
- [ ] Druckfreundliches PDF-Layout
- [ ] Git-Kompatibilität: Datenordner als Repository nutzen
- [ ] Optional: Git-Befehle in der App (committen, pullen, pushen)
- [ ] Tests: Export → Import auf leerem Datenordner

**Fertig, wenn:** Ein Kurs als eine Datei weitergegeben und auf einem zweiten Rechner vollständig importiert werden kann.

## Phase 5 – Feinschliff (1.0)

- [ ] Handschrift auf PDFs und Notizen (Stift, Radierer, Zoom)
- [ ] Aufgaben und Abgabetermine pro Kurs
- [ ] Literaturverwaltung (BibTeX-Import, Quellen an Notizen)
- [ ] Onboarding beim ersten Start
- [ ] Barrierefreiheit: Tastaturnavigation, Kontraste, reduzierte Bewegung
- [ ] Weitere Sprachen vorbereiten
- [ ] Installer für macOS, Windows und Linux
- [ ] Fehlermeldungen und Wiederherstellung nach Abstürzen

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
