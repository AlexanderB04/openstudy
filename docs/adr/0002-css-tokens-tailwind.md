# ADR-0002: CSS-Tokens mit Tailwind statt Komponentenbibliothek

- **Status:** akzeptiert
- **Datum:** 2026-11-30

## Kontext

Die Oberfläche braucht drei Themes (hell, dunkel, farbig) und soll in Phase 0 schnell und ohne unnötige Abhängigkeiten stehen. Eine Komponentenbibliothek wie shadcn/ui würde Tailwind und zusätzliche Radix-Pakete voraussetzen, bevor die ersten eigenen Komponenten existieren.

## Entscheidung

Wir nutzen **Tailwind CSS 4** für Layout und Abstände und definieren Farben, Typografie und Flächen als **CSS-Variablen** in `src/index.css`. Jedes Theme setzt dieselben Variablen über `[data-theme="…"]`.

Eine Komponentenbibliothek wird in Phase 0 **nicht** eingeführt.

## Alternativen

| Option | Warum nicht |
| --- | --- |
| Reines CSS ohne Tailwind | Volle Kontrolle, aber mehr Schreibarbeit für Layout und Responsiveness |
| shadcn/ui + Tailwind | Gute Basis für Dialoge und Formulare, aber zusätzlicher Umfang und eine Kopier-Philosophie, die vor den ersten echten Komponenten nichts bringt |
| CSS-in-JS | Laufzeitkosten und ein weiteres Konzept im Projekt |

## Konsequenzen

**Positiv**

- Themes sind ein einziger Satz Variablen; kein Neubauen von Komponenten.
- Wenige Abhängigkeiten, schneller Build.
- Beiträge bleiben lesbar, weil Layout und Design getrennt sind.

**Negativ**

- Interaktive Bausteine (Dialog, Select, Tooltip) müssen wir selbst bauen oder später ergänzen.
- Tailwind-Klassen und semantische Tokens müssen konsequent getrennt bleiben: Farben immer über `bg-surface`, `text-muted` usw., nie über feste Hex-Werte.

**Neubewertung**

Sobald Dialoge, Menüs und Formulare in größerem Umfang entstehen (Phase 1), prüfen wir shadcn/ui als Ergänzung – ohne die Theme-Tokens zu ersetzen.
