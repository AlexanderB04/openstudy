# Signierung und Notarisierung (macOS)

Aktuell wird OpenStudy **ad-hoc** signiert. Der Build startet lokal, ist aber nicht für die Verteilung an andere Macs notarisiert. macOS zeigt beim ersten Start deshalb möglicherweise eine Warnung.

## Was fehlt

Für eine verteilbare App braucht es:

1. eine Mitgliedschaft im Apple Developer Program,
2. ein Zertifikat **Developer ID Application**,
3. eine Notarisierung über App Store Connect.

Ein Zertifikat **Apple Development** reicht nur für die lokale Entwicklung, nicht für die Weitergabe.

Stand des Projekts prüfen:

```bash
security find-identity -v -p codesigning
```

## Bauen mit Developer ID

Tauri liest die Zugangsdaten aus der Umgebung. Beispiel:

```bash
export APPLE_SIGNING_IDENTITY="Developer ID Application: Name (TEAMID)"
export APPLE_ID="apple@example.com"
export APPLE_PASSWORD="app-specific-password"
export APPLE_TEAM_ID="TEAMID"

pnpm tauri build
```

Für CI empfiehlt sich stattdessen ein App-Store-Connect-API-Key:

```bash
export APPLE_API_ISSUER="issuer-uuid"
export APPLE_API_KEY="key-id"
export APPLE_API_KEY_PATH="/pfad/AuthKey_XXXX.p8"
```

Tauri signiert und notarisiert das DMG, sobald die Variablen gesetzt sind.

## Prüfen

```bash
codesign --verify --deep --strict --verbose=2 \
  src-tauri/target/release/bundle/macos/OpenStudy.app

spctl --assess --type execute --verbose=4 \
  src-tauri/target/release/bundle/macos/OpenStudy.app
```

## Ohne Zertifikat

Der Build bleibt ad-hoc signiert. Beim ersten Start:

1. Rechtsklick auf **OpenStudy.app** → **Öffnen**, oder
2. **Systemeinstellungen → Datenschutz & Sicherheit → Öffnen**.

Die App funktioniert vollständig; es geht nur um die Gatekeeper-Prüfung.
