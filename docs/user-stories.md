# User Stories

## Personas

**Lea – Erstsemester (BWL).** Schreibt in jeder Vorlesung mit, fotografiert Folien ab und findet zwei Wochen später nichts wieder. Nutzt WhatsApp für alles und will keine weitere App mit Konto.

**Jonas – Master (Informatik).** Arbeitet fast nur mit PDF-Skripten, Markierungen und Code. Braucht Formeln und Syntax-Highlighting und will seine Notizen in Git versionieren.

**Aylin – Lerngruppe (Maschinenbau).** Sammelt Zusammenfassungen und schickt sie per WhatsApp herum. Will, dass alle den gleichen Stand haben, ohne sich bei einem Dienst anzumelden.

## Epic 1 – Studium strukturieren

### US-1.1 Semester anlegen

**Als** Lea **möchte ich** ein Semester mit Namen und Zeitraum anlegen, **damit** meine Kurse nicht in einem einzigen Haufen landen.

- Beim ersten Start werde ich gefragt, ob ich ein Semester anlegen will.
- Name, Slug und Zeitraum sind editierbar; der Slug bleibt stabil.
- Es entsteht `2026-WS/semester.md` mit gültigem Frontmatter.
- Das Semester erscheint sofort in der Sidebar.

### US-1.2 Kurs anlegen

**Als** Lea **möchte ich** einem Semester einen Kurs mit Titel, Dozent und Farbe zuordnen.

- Titel ist Pflicht, alles andere optional.
- Der Ordner wird als Slug angelegt und in `kurs.md` beschrieben.
- Der Kurs erscheint unter dem Semester und lässt sich umbenennen, ohne den Ordner zu verschieben.

### US-1.3 Vorlesung anlegen

**Als** Jonas **möchte ich** Vorlesungen nummeriert anlegen, **damit** die Reihenfolge stimmt.

- Nummer und Titel ergeben den Ordnernamen (`01-vektoren`).
- Eine Vorlesung enthält genau eine Notiz und optional eine PDF.
- Sortierung erfolgt numerisch, nicht alphabetisch.

## Epic 2 – Notizen

### US-2.1 Notiz schreiben

**Als** Lea **möchte ich** formatierte Notizen schreiben, ohne Markdown zu lernen.

- Überschriften, Fett/Kursiv, Listen, Aufgaben, Zitate und Code sind per Tastatur und Maus erreichbar.
- Formeln werden beim Tippen als KaTeX dargestellt.
- Es gibt keinen Speichern-Button; gespeichert wird automatisch nach kurzer Pause.

### US-2.2 Datei bleibt lesbar

**Als** Jonas **möchte ich**, dass meine Notiz auch ohne OpenStudy lesbar ist.

- Die Datei ist gültiges Markdown mit YAML-Frontmatter.
- Formatierung wird verlustfrei hin und zurück gewandelt.
- Externe Änderungen werden erkannt und nicht überschrieben.

### US-2.3 Notizen finden

**Als** Lea **möchte ich** nach einem Begriff suchen und den Treffer im Kontext sehen.

- Suche läuft über Titel und Text, mit Trefferhervorhebung.
- Filter nach Semester, Kurs und Tag sind kombinierbar.
- Ein Treffer führt direkt zur Fundstelle in der Notiz.

### US-2.4 Tags und Verknüpfungen

**Als** Jonas **möchte ich** Notizen taggen und verlinken, **damit** Querverbindungen sichtbar werden.

- Tags werden im Frontmatter gespeichert.
- Verknüpfungen erscheinen als Liste „verlinkt von“.
- Ein Klick auf einen Link öffnet die Zielnotiz.

## Epic 3 – Skripte

### US-3.1 PDF importieren

**Als** Jonas **möchte ich** ein Skript in eine Vorlesung legen.

- Die PDF wird in den Datenordner kopiert, das Original bleibt unangetastet.
- Titel und Seitenzahl werden übernommen.
- Fehlerhafte oder geschützte PDFs erzeugen eine verständliche Meldung.

### US-3.2 Markieren und kommentieren

**Als** Jonas **möchte ich** Textstellen markieren und kommentieren.

- Markierungen haben eine Farbe und bleiben beim Zoomen an der richtigen Stelle.
- Kommentare hängen an der Markierung.
- Nach einem Neustart ist alles unverändert vorhanden.

### US-3.3 Markierung mit Notiz verbinden

**Als** Aylin **möchte ich** aus einer Markierung in die passende Notiz springen.

- Eine Markierung kann eine Notiz referenzieren.
- Die Notiz zeigt die Quelle mit Seitenzahl.
- Beide Richtungen funktionieren.

## Epic 4 – Lernen

### US-4.1 Karte aus Markierung

**Als** Aylin **möchte ich** aus einer Markierung eine Karteikarte machen.

- Vorder- und Rückseite sind mit dem markierten Text vorbelegt und editierbar.
- Die Karte merkt sich ihre Quelle.
- Ein Klick speichert, ein zweiter öffnet die Karte zum Bearbeiten.

### US-4.2 Kartenvorschläge

**Als** Lea **möchte ich** Vorschläge aus meinen Überschriften und Markierungen bekommen.

- Vorschläge erscheinen gesammelt pro Kurs.
- Ich kann jeden Vorschlag übernehmen, bearbeiten oder verwerfen.
- Ohne meine Bestätigung wird keine Karte angelegt.

### US-4.3 Lernmodus

**Als** Lea **möchte ich** täglich die fälligen Karten wiederholen.

- Karten werden nach FSRS geplant.
- Ich bewerte mit „Nochmal“, „Schwer“, „Gut“, „Einfach“.
- Der Fortschritt bleibt nach einem Neustart erhalten.
- Die Statistik zeigt fällige Karten, Wiederholungen und Trefferquote.

## Epic 5 – Teilen

### US-5.1 Notiz exportieren

**Als** Aylin **möchte ich** eine Notiz als PDF oder Markdown weitergeben.

- PDF-Export enthält Formatierung, Formeln und Quellen.
- Markdown-Export ist eine einzelne Datei.
- Der Dateiname enthält Kurs und Titel.

### US-5.2 Kurs als Paket exportieren

**Als** Aylin **möchte ich** einen ganzen Kurs als eine Datei teilen.

- Das Paket enthält Manifest, Notizen, Skripte und Karten.
- Die Größe wird vor dem Export angezeigt.
- Der Import prüft das Manifest und zeigt eine Vorschau.

### US-5.3 Per WhatsApp versenden

**Als** Lea **möchte ich** die exportierte Datei direkt im Finder sehen.

- Nach dem Export gibt es „Im Finder zeigen“.
- Der Export legt die Datei an einem Ort ab, den ich wiederfinde.
- Es wird kein Konto und keine Cloud benötigt.

## Epic 6 – Einstellungen

### US-6.1 Theme wählen

**Als** Lea **möchte ich** zwischen hell, dunkel und farbig wechseln.

- Die Wahl gilt sofort und bleibt nach einem Neustart erhalten.
- Ohne Wahl folgt die App dem System.

### US-6.2 Sprache wählen

**Als** internationaler Gast **möchte ich** die Oberfläche auf Deutsch oder Englisch.

- Der Wechsel wirkt sofort, ohne Neustart.
- Die Wahl bleibt erhalten.
- Alle sichtbaren Texte sind übersetzt.

### US-6.3 Datenordner wählen

**Als** Jonas **möchte ich** den Speicherort selbst bestimmen.

- Beim ersten Start wird ein Ordner vorgeschlagen und kann geändert werden.
- Ein vorhandener OpenStudy-Ordner wird erkannt und übernommen.
- Die App schreibt nie außerhalb des gewählten Ordners.

## Nicht in 1.0

- Echtzeit-Kollaboration
- Cloud-Konto und Sync-Dienst
- Mobile Apps
- KI-generierte Zusammenfassungen
- Import aus fremden Notiz-Apps (später)
