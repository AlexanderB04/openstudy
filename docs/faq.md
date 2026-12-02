# Häufige Fragen

## Wo liegen meine Daten?

Standardmäßig unter `~/Documents/OpenStudy`. Der Ordner lässt sich in den Einstellungen ändern. Alle Inhalte sind normale Dateien; OpenStudy funktioniert auch, wenn die App später nicht mehr genutzt wird.

## Kann ich den Ordner mit Obsidian öffnen?

Ja. Notizen sind Markdown mit YAML-Frontmatter. Relative Links funktionieren. Der Ordner `studium/` eignet sich direkt als Obsidian-Vault; persönliche Notizen liegen unter `persoenlich/`.

## Warum warnt macOS beim ersten Start?

Der aktuelle Build ist ad-hoc signiert und nicht notarisiert. Du kannst die App per Rechtsklick → **Öffnen** oder über **Systemeinstellungen → Datenschutz & Sicherheit → Öffnen** starten. Die Schritte für eine Developer-ID-Signierung stehen in [docs/signing.md](signing.md).

## Werden Bilder in die Markdown-Datei eingebettet?

Nein. Beim Einfügen legt OpenStudy eine Datei unter `bilder/` neben der Notiz an und verlinkt sie relativ. Große Bilder werden auf höchstens 1800 px verkleinert und als WebP gespeichert. Dadurch bleiben Notizen klein und auch in Obsidian lesbar.

## Funktionieren Wikilinks?

Ja. `[[Titel]]` und `[[Titel|Anzeige]]` werden beim Tippen und beim Öffnen aufgelöst. Gespeichert wird ein relativer Markdown-Link, damit die Datei auch außerhalb von OpenStudy funktioniert.

## Wird der PDF-Export mit Markierungen gespeichert?

Ja. **Skript → PDF exportieren** legt eine Kopie mit allen farbigen Markierungen und handschriftlichen Strichen an. Das Original bleibt unverändert. Kommentare zu Markierungen werden noch nicht in das PDF geschrieben.

## Wie verschiebe ich eine Notiz in einen anderen Kurs?

Notiz öffnen und im Kopf auf **Verschieben** klicken. Wähle den Zielkurs. PDF, Bilder, Karten und Annotationen wandern mit. Ungespeicherte Änderungen werden vorher gesichert.

## Was passiert beim Verschieben mit Links?

Relative Links auf die Notiz werden automatisch neu berechnet, ebenso Links innerhalb der Notiz. Der Suchindex wird neu aufgebaut. Externe Links bleiben unverändert.

## Können persönliche Notizen in ein anderes Notizbuch?

Ja. Verlinkte Bilder werden in den `bilder/`-Ordner des Zielnotizbuchs kopiert und die Pfade angepasst.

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

Markdown, PDF und ein OpenStudy-Paket (ZIP). Der Notiz-Export als PDF ist textbasiert; komplexe Formatierungen werden noch nicht übernommen. Markierungen im Skript bleiben über **Skript → PDF exportieren** erhalten.

## Wo melde ich Fehler?

Sobald das Repository auf GitHub veröffentlicht ist, über Issues. Sicherheitslücken bitte nicht öffentlich, siehe [SECURITY.md](../SECURITY.md).
