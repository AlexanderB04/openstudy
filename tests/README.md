# Tests

Hier entstehen die automatisierten Tests. Die Strategie steht in [docs/architecture.md](../docs/architecture.md).

## Geplant

| Ebene | Werkzeug | Start |
| --- | --- | --- |
| Unit-Tests | Vitest | Phase 1 (Parser, Serializer, Theme) |
| Komponenten | Testing Library | Phase 1 (Editor, Kursbaum) |
| Ende-zu-Ende | Playwright | Phase 1 (Notiz anlegen, suchen, Neustart) |
| Rust | `cargo test` | Phase 1 (Dateiformat, Index, Konflikte) |

## Regeln

- Jeder Test arbeitet in einem temporären Ordner.
- Fixtures liegen unter `tests/fixtures/` und enthalten keine echten personenbezogenen Daten.
- Tests, die Dateien schreiben, räumen selbst auf.
- Ein fehlgeschlagener Test beschreibt den erwarteten Zustand, nicht die Implementierung.
