# Sicherheit

## Unterstützte Versionen

OpenStudy befindet sich in der Entwicklung. Sicherheitsupdates gibt es für die jeweils aktuelle Version.

| Version | Unterstützt |
| --- | --- |
| 0.1.x | ja |
| älter | nein |

## Eine Schwachstelle melden

Bitte erstelle **kein** öffentliches Issue, wenn du eine Sicherheitslücke vermutest. Das Projekt wird derzeit lokal entwickelt; sobald das Repository auf GitHub veröffentlicht ist, wird dort Private Vulnerability Reporting aktiviert. Bis dahin wende dich vertraulich an die Maintainer:innen.

Eine gute Meldung enthält:

- eine Beschreibung der Schwachstelle und ihrer Auswirkungen,
- Schritte zum Nachvollziehen,
- betroffene Version und Plattform,
- falls vorhanden: einen Vorschlag zur Behebung.

Wir bestätigen den Eingang innerhalb weniger Tage und halten dich über den Fortschritt auf dem Laufenden.

## Sicherheitsprinzipien des Projekts

- **Lokal zuerst.** Keine Konten, keine Telemetrie, keine Serververbindung ohne ausdrückliche Funktion.
- **Offene Dateien.** Notizen bleiben lesbare Markdown-Dateien; PDFs werden nie verändert.
- **Schmale Angriffsfläche.** Tauri-Berechtigungen werden nur ergänzt, wenn eine Funktion sie braucht.
- **Keine Ausführung von Inhalten.** Markdown und PDFs werden dargestellt, nicht ausgeführt.
