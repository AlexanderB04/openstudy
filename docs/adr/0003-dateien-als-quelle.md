# ADR-0003: Dateien als Quelle der Wahrheit

- **Status:** akzeptiert
- **Datum:** 2026-11-30

## Kontext

Notizen, Skripte und Karteikarten könnten entweder in einer Datenbank oder in Dateien liegen. Eine Datenbank ist schneller und einfacher konsistent; Dateien sind portabel, versionierbar und überleben die App.

## Entscheidung

**Der Datenordner ist die Quelle der Wahrheit.** Notizen liegen als Markdown, Karten als JSON, Annotationen als JSON neben der PDF. SQLite hält ausschließlich einen Index für Suche und Verknüpfungen und darf jederzeit gelöscht und neu aufgebaut werden.

## Alternativen

| Option | Warum nicht |
| --- | --- |
| Nur SQLite | Schnell und konsistent, aber Daten sind ohne App verloren und Git-Diffs unbrauchbar |
| Nur Dateien, Suche per Scan | Kein Lock-in, aber langsam bei vielen Notizen und aufwendige Verknüpfungen |
| Hybrid mit Datenbank als Wahrheit | Zwei Wahrheiten führen zu Konflikten und schwer erklärbaren Datenverlusten |

## Konsequenzen

**Positiv**

- Nutzer behalten ihre Daten, auch wenn das Projekt eingestellt wird.
- Git, Obsidian und VS Code funktionieren ohne Export.
- Backups sind einfache Kopien.
- Die Datenbank kann jederzeit verworfen werden.

**Negativ**

- Die App muss Datei- und Indexzustand abgleichen.
- Externe Änderungen brauchen einen Watcher und Konfliktbehandlung.
- Schreibvorgänge müssen atomar sein.

**Regeln**

1. Nur der Rust-Kern schreibt.
2. Jede Änderung: temporäre Datei, `fsync`, Umbenennen, Backup.
3. Der Index wird bei Abweichung neu aufgebaut, nie als Autorität behandelt.
4. Konflikte werden gemeldet, nicht still überschrieben.
