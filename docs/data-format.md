# Datenformat

## Grundsätze

- **Markdown ist die Quelle der Wahrheit.** Jede Notiz ist eine `.md`-Datei mit YAML-Frontmatter und lesbarem Text.
- **UTF-8, LF, ein abschließender Zeilenumbruch.** Beim Speichern normalisiert.
- **PDFs bleiben unverändert.** Annotationen liegen in einer eigenen Datei daneben.
- **Ordner und Dateinamen sind stabil.** Umbenennen in der App ändert den Anzeigenamen im Frontmatter, nicht den Pfad.
- **Alles ist optional lesbar.** Ohne OpenStudy bleiben Notizen, Skripte und Karten verständlich.

## Ordnerstruktur

```
OpenStudy-Daten/
├── studium/
│   ├── bsc-informatik/               Studiengang (Slug)
│   │   ├── studiengang.md            Metadaten des Studiengangs
│   │   └── wise-2026-27/             Semester (Slug)
│   │       ├── semester.md           Metadaten des Semesters
│   │       └── lineare-algebra/      Kurs (Slug)
│   │           ├── kurs.md
│   │           ├── vorlesungen/
│   │           │   ├── 01-vektoren/  Vorlesung (Nummer + Slug)
│   │           │   │   ├── notiz.md
│   │           │   │   ├── skript.pdf
│   │           │   │   └── annotationen.json
│   │           │   └── 02-matrizen/
│   │           │       └── notiz.md
│   │           ├── karten/
│   │           │   └── karten.json   Karteikarten des Kurses
│   │           └── aufgaben.md       Aufgaben und Termine
├── persoenlich/
│   ├── alltag/                       Notizbuch (Slug)
│   │   ├── notizbuch.md              Metadaten des Notizbuchs
│   │   ├── einkaufsliste.md          freie Notiz
│   │   └── ideen.md
│   └── journal/
│       ├── notizbuch.md
│       └── 2026-11-30.md             Tagesnotiz
└── .openstudy/
    ├── index.sqlite                  Suchindex, jederzeit neu aufbaubar
    ├── settings.json                 lokale Einstellungen
    └── backups/                      automatische Sicherungen
```

Zusätzlich liegen Karteikarten unter `karten/karten.json` pro Kurs oder Notizbuch und die Literaturverwaltung in `literatur.json` im Wurzelordner.

Der Datenordner ist frei wählbar. Standard ist `~/Documents/OpenStudy`. Semester aus der alten flachen Struktur werden beim Start automatisch in den Studiengang `mein-studium` verschoben und mit den neuen Feldern ergänzt.


### Schulbereich `schule/`

Der Schulbereich nutzt dieselbe Ordnerlogik wie `studium/`, legt aber Schulprofile unter `schule/` ab:

```
schule/
└── gymnasium-musterstadt/
    ├── studiengang.md        schema: openstudy/program@2, area: schule,
    │                         degree: abitur, school_type: gymnasium
    └── hj1-2026-27/
        ├── semester.md       schema: openstudy/semester@3, term: hj1|hj2, number: 11
        └── mathematik/
            ├── kurs.md       schema: openstudy/course@2, level: lk|gk, hours: 5
            ├── vorlesungen/01-trigonometrie/notiz.md
            ├── karten/karten.json
            └── aufgaben.md
```

- `term`: `hj1` (1. Halbjahr, 1. August bis 31. Januar) oder `hj2` (2. Halbjahr, 1. Februar bis 31. Juli); `year` ist das Startjahr des Schuljahres.
- `degree`: `abitur`, `msa` oder `other`; `school_type`: `gymnasium`, `realschule`, `gesamtschule`, `grundschule`, `berufsschule` oder `other`.
- Bestehende Dateien in `studium/` und `persoenlich/` bleiben unverändert gültig.

## Frontmatter

### `studiengang.md`

```yaml
---
schema: openstudy/program@1
title: B.Sc. Informatik
slug: bsc-informatik
degree: bachelor
start: 2026
color: "#206A4F"
order: 1
created: 2026-11-30T10:00:00+01:00
updated: 2026-11-30T10:00:00+01:00
---
```

### `semester.md`

```yaml
---
schema: openstudy/semester@2
title: WiSe 2026/27
slug: wise-2026-27
program: bsc-informatik
term: wise
year: 2026
number: 3
order: 2
start: 2026-10-01
end: 2027-03-31
created: 2026-11-30T10:00:00+01:00
updated: 2026-11-30T10:00:00+01:00
---
```

- `term`: `wise` oder `sose`
- `year`: Startjahr; WiSe 2026/27 verwendet `2026`
- `number`: optionales Fachsemester
- `order`: manuelle Sortierung innerhalb des Studiengangs
- Zeitraum wird beim Anlegen automatisch gesetzt

### `kurs.md`

```yaml
---
schema: openstudy/course@1
title: Lineare Algebra I
slug: lineare-algebra
semester: 2026-WS
lecturer: Prof. Dr. Beispiel
credits: 8
color: "#206A4F"
order: 1
created: 2026-11-30T10:00:00+01:00
updated: 2026-11-30T10:00:00+01:00
---
```

### `notiz.md`

```yaml
---
schema: openstudy/note@1
title: Vektoren und Räume
slug: 01-vektoren
area: studium
program: bsc-informatik
course: lineare-algebra
semester: wise-2026-27
lecture: 1
order: 1
tags: [definition, klausurrelevant]
created: 2026-11-30T10:00:00+01:00
updated: 2026-11-30T10:42:00+01:00
---

# Vektoren und Räume

Ein Vektorraum über einem Körper $K$ ist eine Menge $V$ mit …
```

### Persönliche Notiz

```yaml
---
schema: openstudy/note@1
title: Einkaufsliste
slug: einkaufsliste
area: persoenlich
notebook: alltag
order: 0
tags: [alltag]
created: 2026-11-30T18:00:00+01:00
updated: 2026-11-30T18:05:00+01:00
---

- Milch
- Brot
```

### `notizbuch.md`

```yaml
---
schema: openstudy/notebook@1
title: Alltag & Ideen
slug: alltag
area: persoenlich
color: "#206A4F"
order: 1
created: 2026-11-30T18:00:00+01:00
updated: 2026-11-30T18:00:00+01:00
---
```

Regeln:

- `schema` erlaubt spätere Migrationen.
- `slug` bleibt beim Umbenennen stabil.
- `area` unterscheidet `studium` und `persoenlich`; ältere Notizen ohne Feld gelten als `studium`.
- `program` verknüpft die Notiz mit dem Studiengang.
- `tags` sind eine Liste kleingeschriebener Begriffe.
- Der Markdown-Text enthält keine HTML-Blöcke; Formeln als `$…$`/`$$…$$`, Code als Fenced Blocks.

## Lernziele

Notizen können einen Abschnitt `## Lernziele` (oder `## Learning objectives`) mit Ankreuzpunkten enthalten:

```markdown
## Lernziele

- [ ] Satz des Pythagoras anwenden
- [ ] Sinus und Kosinus berechnen
```

Jede Karte aus derselben Notiz gilt als Abdeckung eines Lernziels, wenn ihr Front-, Rück- oder Quelltext ein Schlüsselwort des Lernziels enthält; hat eine Notiz genau ein Lernziel, deckt jede Karte der Notiz es ab. Als gemeistert gilt ein Lernziel, wenn eine zugehörige Karte eine FSRS-Stabilität von mindestens 7 Tagen erreicht hat.

## Annotationen

`annotationen.json` liegt neben der PDF und beschreibt nur Markierungen – nie die PDF selbst.

```json
{
  "schema": "openstudy/annotations@1",
  "file": "skript.pdf",
  "pageCount": 42,
  "highlights": [
    {
      "id": "01J8Z3K4T7",
      "page": 7,
      "rects": [
        { "x": 0.12, "y": 0.31, "w": 0.54, "h": 0.02 }
      ],
      "color": "yellow",
      "text": "Ein Vektorraum ist eine Menge mit zwei Verknüpfungen.",
      "comment": "Definition aus der Vorlesung",
      "created": "2026-11-30T11:00:00+01:00",
      "updated": "2026-11-30T11:02:00+01:00"
    }
  ],
  "ink": []
}
```

- Koordinaten sind relativ zur Seite (`0…1`), damit Zoom und Fenstergröße keine Rolle spielen.
- `ink` ist für Handschrift reserviert (Phase 5) und bleibt zunächst leer.
- Geht die JSON verloren, bleibt die PDF nutzbar; nur die Markierungen fehlen.

## Karteikarten

`karten/karten.json` bündelt die Karten eines Kurses oder Fachs. Seit Version 1.7 wird das Schema `openstudy/cards@2` geschrieben; ältere `@1`-Dateien werden weiter gelesen und beim nächsten Speichern aktualisiert. Zusätzliche Felder: `kind` (`basic`, `cloze`, `image-occlusion`), `cloze`, `image`, `masks`, `reversed`, `typed`, `suspended` und `history` (letzte 200 Bewertungen mit `rating` und vorherigem FSRS-Zustand für „Rückgängig“).

```json
{
  "schema": "openstudy/cards@1",
  "cards": [
    {
      "id": "01J8Z4M2Q9",
      "front": "Was ist ein Vektorraum?",
      "back": "Eine Menge V über einem Körper K mit Addition und skalarer Multiplikation, die die Vektorraumaxiome erfüllt.",
      "tags": ["definition"],
      "source": {
        "note": "vorlesungen/01-vektoren/notiz.md",
        "highlight": null
      },
      "created": "2026-11-30T11:10:00+01:00",
      "fsrs": {
        "due": "2026-12-01T08:00:00+01:00",
        "stability": 2.4,
        "difficulty": 4.1,
        "reps": 1,
        "lapses": 0,
        "state": "review"
      }
    }
  ]
}
```

- `source` hält fest, woher die Karte stammt – dadurch bleibt der Bezug zur Notiz erhalten.
- Der FSRS-Zustand ist pro Karte gespeichert, nicht in der Datenbank. Ein Neuaufbau des Index verliert keinen Lernfortschritt.

## Aufgaben

`aufgaben.md` ist eine normale Markdown-Datei mit Aufgabenliste:

```markdown
# Aufgaben

- [ ] Übungsblatt 3 abgeben · 2026-12-04
- [ ] Übungsblatt 4 · 2026-12-11 · !hoch · #mathe · [[Vektoren und Räume]]
- [x] Vorlesung 2 nachbereiten
```

Optionale Segmente nach dem Titel werden mit ` · ` getrennt: Datum (`JJJJ-MM-TT`), Priorität (`!hoch`, `!niedrig`), Tags (`#tag`) und Notizlink (`[[Titel]]`). Ältere Zeilen mit nur Titel und Datum bleiben gültig.

Termine werden als ISO-Datum hinter dem Mittelpunkt erkannt. Das Format bleibt bewusst menschlich lesbar.

## Literatur

`literatur.json` im Wurzelordner sammelt Quellen für alle Bereiche:

```json
{
  "schema": "openstudy/bibliography@1",
  "entries": [
    {
      "id": "01J8Z5...",
      "key": "knuth1984",
      "title": "The TeXbook",
      "author": "Knuth, Donald E.",
      "year": "1984",
      "url": "https://example.org"
    }
  ]
}
```

BibTeX-Dateien werden beim Import gelesen; vorhandene Schlüssel werden nicht doppelt angelegt.


## Termine

`termine.json` im Wurzelordner speichert Klausuren, Tests, Abgaben und sonstige Termine:

```json
{
  "schema": "openstudy/events@1",
  "events": [
    {
      "id": "…",
      "title": "Mathe-Klausur",
      "date": "2026-12-15",
      "kind": "klausur",
      "course": "schule/gymnasium/hj1-2026-27/mathematik"
    }
  ]
}
```

- `kind`: `klausur`, `test`, `abgabe` oder `sonstiges`.
- `course` ist optional und verweist auf einen Kartenstapel (Fach/Kurs) für den Lernplaner.
- Export und Import als `.ics` sind möglich; der Export enthält ganztägige Termine.


## Stundenplan

`stundenplan.json` im Wurzelordner speichert wiederkehrende Unterrichtsstunden:

```json
{
  "schema": "openstudy/timetable@1",
  "slots": [
    {
      "id": "…",
      "day": 1,
      "start": "08:00",
      "end": "09:30",
      "subject": "Mathematik",
      "teacher": "Frau Muster",
      "room": "R101"
    }
  ]
}
```

- `day`: `1` (Montag) bis `7` (Sonntag); `start`/`end` im Format `HH:MM`, `end` muss nach `start` liegen.
- Die heutigen Stunden erscheinen im „Heute“-Dashboard.

## Noten

`noten.json` im Wurzelordner ist optional und lokal:

```json
{
  "schema": "openstudy/grades@1",
  "entries": [
    {
      "id": "…",
      "title": "Mathe-Klausur 1",
      "kind": "klausur",
      "grade": 2.0,
      "weight": 2.0,
      "date": "2026-12-10",
      "course": "Mathematik"
    }
  ]
}
```

- `kind`: `klausur`, `test`, `muendlich`, `hausaufgabe` oder `sonstiges`; `grade` liegt zwischen 1,0 und 6,0.
- Alternativ können `points` und `maxPoints` angegeben werden; daraus wird eine Note abgeleitet (≥87 % → 1, ≥75 % → 2, ≥63 % → 3, ≥50 % → 4, ≥30 % → 5, sonst 6).
- Der gewichtete Schnitt wird über `weight` berechnet.

## Schnellerfassung

Kurznotizen landen im Notizbuch `persoenlich/schnellerfassung/` in der Datei `schnellerfassung.md` und werden als normale Markdown-Notiz gespeichert.


## Sync-Zustand

Nach einem WebDAV-Abgleich speichert `.openstudy/sync-state.json` den zuletzt abgeglichenen Hash:

```json
{
  "schema": "openstudy/sync-state@1",
  "lastSyncedHash": "…",
  "lastSyncAt": "2026-12-24T10:00:00+01:00"
}
```

Der Zustand ist rein lokal. Der Vergleich mit den Hashes des aktuellen Snapshots und des Remote-Pakets erkennt lokale und entfernte Änderungen sowie Konflikte. Die Remote-Datei selbst ist ein optional mit AES-256-CBC verschlüsseltes ZIP-Backup des Datenordners.

## Index

`.openstudy/index.sqlite` ist wegwerfbar. Tabellen (geplant):

| Tabelle | Inhalt |
| --- | --- |
| `notes` | Pfad, Titel, Kurs, Semester, Zeitstempel, Hash |
| `notes_fts` | FTS5-Index über Titel und Text |
| `links` | Verknüpfungen zwischen Notizen |
| `cards` | Karten-ID, Kurs, Fälligkeit (Spiegel der JSON) |
| `annotations` | Datei, Seite, Kurztext (Spiegel der JSON) |

Beim Start wird die Dateiversion mit dem Index verglichen (Hash und `updated`). Abweichungen führen zu gezieltem Nachladen oder einem vollständigen Neuaufbau.

## Schreiben und Sichern

1. Inhalt validieren und normalisieren.
2. `<datei>.tmp` schreiben, `fsync`, atomar umbenennen.
3. Vorherige Fassung nach `.openstudy/backups/` kopieren (Rotation: 20 pro Datei).
4. Index aktualisieren.

## Import und Export

Ein OpenStudy-Paket ist ein ZIP:

```
mein-kurs.openstudy.zip
├── manifest.json          schema, Titel, Version, Ersteller, Datum
├── kurs.md
├── vorlesungen/…
├── karten/karten.json
└── README.md              lesbare Beschreibung
```

Beim Import wird zuerst das Manifest geprüft, dann eine Vorschau gezeigt. Konflikte (gleicher Slug, gleicher Pfad) werden gemeldet, nie still überschrieben.

## Kompatibilität

- **Obsidian:** Notizen lassen sich als Vault öffnen. Relative Markdown-Links und Bilder funktionieren sofort. `[[Titel]]` wird beim Öffnen aufgelöst und als relativer Link gespeichert.
- **VS Code:** reine Markdown-Dateien, keine proprietären Erweiterungen nötig.
- **Git:** der Datenordner ist ein normales Verzeichnis; `.openstudy/index.sqlite` und Backups gehören in `.gitignore`.

## Tabellen, Bilder und Wikilinks

### Tabellen

Tabellen sind GitHub-Flavored Markdown und bleiben in jedem Editor lesbar:

```markdown
| Begriff   | Bedeutung                |
| --------- | ------------------------ |
| Basis     | linear unabhängig        |
| Dimension | Anzahl der Basisvektoren |
```

In OpenStudy lassen sich Zeilen und Spalten über die Tabellenleiste ergänzen und löschen.

### Bilder

Bilder werden nicht in die Markdown-Datei eingebettet, sondern neben der Notiz abgelegt:

```
notiz.md
bilder/notiz-20261202-114500-ab12cd34.webp
```

Im Markdown steht ein relativer Link:

```markdown
![Skizze](bilder/notiz-20261202-114500-ab12cd34.webp)
```

- Große Bilder werden beim Einfügen auf höchstens 1800 px verkleinert und als WebP gespeichert.
- GIFs bleiben unverändert.
- Maximal 10 MB pro Bild.
- Relative Pfade funktionieren auch in Obsidian und beim Kopieren des Ordners.

### Wikilinks

`[[Titel]]` und `[[Titel|Anzeige]]` werden beim Tippen und beim Öffnen einer Notiz aufgelöst. Gespeichert wird ein relativer Markdown-Link:

```markdown
[Anzeige](../../analysis-i/vorlesungen/01-folgen/notiz.md)
```

Das hält die Dateien außerhalb von OpenStudy lesbar. Gibt es keine Notiz mit dem Titel, bleibt der Wikilink als Text erhalten.

## Notizen verschieben

Eine Notiz lässt sich über die Schaltfläche **Verschieben** im Notizkopf einem anderen Kurs oder Notizbuch zuordnen.

- **Vorlesungsnotiz:** Der gesamte Vorlesungsordner wandert mit PDF, `annotationen.json`, Bildern und Karten. `program`, `semester`, `course` und `lecture` werden angepasst; der Slug bleibt stabil.
- **Persönliche Notiz:** Die Markdown-Datei wandert in das Zielnotizbuch, `notebook` wird aktualisiert. Verlinkte Bilder werden nach `bilder/` des Zielnotizbuchs kopiert.
- **Links:** Alle relativen Markdown-Links auf die verschobene Notiz werden neu berechnet; Links innerhalb der Notiz werden an den neuen Ort angepasst. Externe Links bleiben unverändert.
- **Index:** Der Suchindex wird nach dem Verschieben neu aufgebaut.

## Papierkorb und Sicherungen

```
.openstudy/
├── trash/
│   ├── index.json
│   └── 20261202T101500-lineare-algebra/
└── backups/
    ├── index.json
    └── entries/<uuid>.bak
```

- `trash/index.json`: ursprünglicher Pfad, Name, Typ, Löschzeitpunkt
- `backups/index.json`: Originalpfad, Zeitpunkt, Grund, Größe
- Pro Datei bleiben 20 Sicherungen
- Beide Indizes sind interne Hilfsdateien; die eigentlichen Inhalte bleiben normale Dateien

## Offene Punkte

- Ob Notizen zusätzlich eine stabile ID im Frontmatter brauchen (für Umbenennungen ohne Linkbruch).
- Ob Karten pro Datei oder pro Kurs gebündelt werden (aktuell: pro Kurs).
- Wie Handschrift in `annotationen.json` abgelegt wird (Phase 5).
