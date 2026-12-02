# Häufige Fragen

## Wo liegen meine Daten?

Standardmäßig unter `~/Documents/OpenStudy`. Der Ordner lässt sich in den Einstellungen ändern. Alle Inhalte sind normale Dateien; OpenStudy funktioniert auch, wenn die App später nicht mehr genutzt wird.

## Kann ich den Ordner mit Obsidian öffnen?

Ja. Notizen sind Markdown mit YAML-Frontmatter. Relative Links funktionieren. Der Ordner `studium/` eignet sich direkt als Obsidian-Vault; persönliche Notizen liegen unter `persoenlich/`.

## Warum warnt macOS beim ersten Start?

Der aktuelle Build ist nicht signiert oder notarisiert. Du kannst die App über **Systemeinstellungen → Datenschutz & Sicherheit → Öffnen** starten. Für eine breite Verteilung ist eine Signierung geplant.

## Löschen – wo landen meine Dateien?

Im Papierkorb unter `.openstudy/trash`. Über **Einstellungen → Daten & Sicherheit → Papierkorb** lassen sie sich wiederherstellen oder endgültig löschen.

## Wie viele Sicherungen gibt es?

Pro Datei die letzten 20. Ältere werden automatisch entfernt. Sichtbar sind sie in den Einstellungen unter **Sicherungen**.

## Kann ich ein Backup auf einem anderen Rechner öffnen?

Ja. **Datenordner exportieren** erzeugt ein ZIP. Auf dem anderen Rechner **Aus Backup wiederherstellen** wählen; das ZIP wird in einen neuen Ordner entpackt und geöffnet.

## Warum fehlen alte Papierkorb-Einträge im Wiederherstellen?

Einträge aus Versionen vor 1.3 haben keinen Index mit dem Originalpfad. Sie werden angezeigt, können aber nur manuell aus `.openstudy/trash` gerettet werden.

## Synchronisieren mehrere Geräte?

Noch nicht eingebaut. Der Datenordner ist aber ein normales Verzeichnis und kann über Git, Syncthing oder einen Cloud-Ordner synchronisiert werden. Gleichzeitige Änderungen auf zwei Geräten können Konflikte erzeugen.

## Welche Formate kann ich exportieren?

Markdown, PDF und ein OpenStudy-Paket (ZIP). PDF-Export ist derzeit textbasiert; Formatierungen und Markierungen werden noch nicht übernommen.

## Wo melde ich Fehler?

Sobald das Repository auf GitHub veröffentlicht ist, über Issues. Sicherheitslücken bitte nicht öffentlich, siehe [SECURITY.md](../SECURITY.md).
