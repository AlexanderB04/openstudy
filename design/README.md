# Design

Hier entstehen Wireframes, Theme-Entwürfe und Screenshots.

## Inhalt

- `wireframes/` – Skizzen für Startseite, Editor, PDF-Reader, Lernmodus
- `themes/` – Farbpaletten und Typografie der drei Themes
- `icons/` – App-Icon und Symbolvarianten

## Regeln

- Entwürfe als PNG oder SVG ablegen, mit Datum im Dateinamen.
- Farben immer als Token benennen (`bg`, `surface`, `ink`, `muted`, `line`, `accent`), nicht als „Grün 2“.
- Screenshots zeigen echte Zustände, keine erfundenen Daten.
- Die drei Themes werden gemeinsam geprüft: hell, dunkel, farbig.

## Aktuelle Tokens

Die verbindlichen Werte stehen in `src/index.css`. Kurzfassung:

| Token | Bedeutung |
| --- | --- |
| `bg` | Fensterhintergrund |
| `surface` | Karten und Panels |
| `elevated` | Eingaben, Chips, Footer |
| `ink` | Haupttext |
| `muted` | Sekundärtext |
| `line` | Rahmen und Trennlinien |
| `accent` | Primärfarbe, aktive Elemente |
| `accent-soft` | Hintergrund für aktive Flächen |
| `accent-ink` | Text auf Akzentflächen |
