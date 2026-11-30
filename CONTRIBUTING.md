# Mitmachen bei OpenStudy

Danke, dass du dabei sein willst. OpenStudy lebt von Studierenden, die ihre Werkzeuge selbst bauen – und von allen, die Fehler finden, Texte verbessern oder Ideen einbringen.

## Bevor du loslegst

- Öffne für größere Änderungen zuerst ein Issue. So vermeiden wir doppelte Arbeit.
- Für kleine Korrekturen (Tippfehler, Doku, offensichtliche Bugs) reicht ein Pull Request.
- Der [Verhaltenskodex](CODE_OF_CONDUCT.md) gilt für alle Bereiche des Projekts.

## Entwicklungsumgebung

Voraussetzungen:

- Node.js ≥ 22 und [pnpm](https://pnpm.io)
- Rust (stable) über [rustup](https://rustup.rs)
- macOS: Xcode Command Line Tools
- Windows: WebView2 (bei aktuellen Windows-Versionen vorinstalliert)
- Linux: `libwebkit2gtk-4.1-dev`, `build-essential`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`

```bash
pnpm install
pnpm tauri dev
```

Nützliche Befehle:

```bash
pnpm check                                        # TypeScript
pnpm build                                        # Frontend-Produktionsbuild
cargo check --manifest-path src-tauri/Cargo.toml  # Rust
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
```

## Arbeitsweise

- Branches: `feat/kurzbeschreibung`, `fix/kurzbeschreibung`, `docs/kurzbeschreibung`
- Commits: [Conventional Commits](https://www.conventionalcommits.org) – `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`
- Kleine, nachvollziehbare Commits statt eines großen Sammel-Commits.
- Keine Änderungen an fremden Features im selben Pull Request.

## Code

- TypeScript: `strict` ist aktiv; keine `any`, wenn es sich vermeiden lässt.
- Rust: `cargo fmt` und `cargo check` müssen sauber durchlaufen.
- Kommentare und Bezeichner auf Englisch, damit der Code für alle lesbar bleibt.
- Neue UI-Texte immer in **beiden** Dateien ergänzen: `src/i18n/de.json` und `src/i18n/en.json`. Keine fest eingebauten Strings in Komponenten.
- Farben und Abstände über die CSS-Variablen in `src/index.css` lösen, nicht über feste Hex-Werte in Komponenten.
- Neue Abhängigkeiten bitte kurz im Pull Request begründen.

## Pull Requests

Ein guter Pull Request enthält:

- eine kurze Beschreibung des Problems und der Lösung,
- einen Verweis auf das zugehörige Issue (`Closes #123`),
- Screenshots bei sichtbaren Änderungen,
- einen Hinweis, was du getestet hast,
- die Bestätigung, dass `pnpm check`, `pnpm build` und `cargo check` laufen.

Die CI prüft Typen, Frontend-Build und Rust. Pull Requests mit roten Checks werden nicht zusammengeführt.

## Gute erste Aufgaben

Such im Issue-Tracker nach `good first issue`. Typische Einstiege:

- Übersetzungen verbessern oder fehlende Texte ergänzen,
- Dokumentation korrigieren,
- kleine UI-Verbesserungen mit Screenshot,
- Tests für bestehende Funktionen schreiben.

## Sprache

Issues und Pull Requests dürfen auf Deutsch oder Englisch sein. Die Dokumentation ist derzeit auf Deutsch; eine englische Fassung ist geplant. Die App-Oberfläche ist zweisprachig.

## Lizenz

Mit deinem Beitrag stimmst du zu, dass er unter der [GPL-3.0-or-later](LICENSE) veröffentlicht wird. Es gibt keinen CLA und keine Rechteabtretung.
