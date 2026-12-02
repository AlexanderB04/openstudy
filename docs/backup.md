# Sicherungen und Wiederherstellung

## Automatische Sicherungen

Vor jedem Schreiben einer Datei legt OpenStudy eine Sicherung an:

```
.openstudy/backups/
├── index.json
└── entries/<uuid>.bak
```

- Pro Datei werden die letzten **20** Sicherungen aufbewahrt.
- Ältere Sicherungen werden automatisch entfernt.
- Der Index enthält Originalpfad, Zeitpunkt, Grund und Größe.

Sicherungen sind in den Einstellungen unter **Daten & Sicherheit → Sicherungen** sichtbar und lassen sich dort wiederherstellen. Vor dem Überschreiben wird die aktuelle Fassung selbst gesichert.

## Papierkorb

Gelöschte Notizen, Kurse, Semester und Studiengänge wandern nach `.openstudy/trash`.

- `index.json` merkt sich den ursprünglichen Pfad.
- Wiederherstellen legt den Eintrag am Originalort ab; existiert er bereits, wird ein Suffix angehängt.
- Endgültiges Löschen entfernt den Eintrag aus dem Papierkorb.
- Der Papierkorb wird nicht automatisch geleert.
- Alte Einträge ohne Index können angezeigt, aber nicht automatisch wiederhergestellt werden.

## Gesamtbackup

**Datenordner exportieren** erzeugt ein ZIP mit allen Notizen, PDFs, Karten, Aufgaben und der Literaturliste. `.openstudy` mit Index und Sicherungen ist nicht enthalten.

**Aus Backup wiederherstellen** entpackt das ZIP in einen **neuen, leeren Ordner** und wechselt anschließend dorthin. Der bisherige Datenordner bleibt unangetastet. Das ist der sicherste Weg, ein Backup zu prüfen.

## Was tun bei Problemen?

1. App schließen.
2. Eine Kopie des Datenordners anlegen.
3. Sicherung über die Einstellungen wiederherstellen.
4. Wenn die App nicht startet: Datenordner umbenennen, App neu starten, neuen Ordner anlegen und die Notizen anschließend zurückkopieren.

Notizen sind Markdown-Dateien. Im Notfall reicht ein Texteditor, um Inhalte zu retten.
