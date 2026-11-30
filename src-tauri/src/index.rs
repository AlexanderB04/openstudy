use std::path::Path;

use rusqlite::{Connection, params};
use walkdir::WalkDir;

use crate::frontmatter;
use crate::model::SearchHit;

/// Opens the search index and makes sure the FTS5 table exists.
pub fn open(db_path: &Path) -> Result<Connection, String> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|error| format!("Indexordner konnte nicht angelegt werden: {error}"))?;
    }

    let connection = Connection::open(db_path)
        .map_err(|error| format!("Index konnte nicht geöffnet werden: {error}"))?;

    connection
        .execute_batch(
            "PRAGMA journal_mode = WAL;
             CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
                 path UNINDEXED,
                 title,
                 body,
                 tokenize = 'unicode61 remove_diacritics 2'
             );",
        )
        .map_err(|error| format!("Suchindex konnte nicht angelegt werden: {error}"))?;

    Ok(connection)
}

/// Rebuilds the whole index from the Markdown files in `root`.
pub fn rebuild(db_path: &Path, root: &Path) -> Result<usize, String> {
    let mut connection = open(db_path)?;
    let transaction = connection
        .transaction()
        .map_err(|error| format!("Index-Transaktion fehlgeschlagen: {error}"))?;

    transaction
        .execute("DELETE FROM notes_fts", [])
        .map_err(|error| format!("Index konnte nicht geleert werden: {error}"))?;

    let mut count = 0;

    for entry in WalkDir::new(root)
        .follow_links(false)
        .into_iter()
        .filter_entry(|entry| entry.file_name() != ".openstudy")
        .filter_map(Result::ok)
    {
        if !entry.file_type().is_file() || entry.file_name() != "notiz.md" {
            continue;
        }

        let path = entry.path();
        let relative = path
            .strip_prefix(root)
            .map(|value| value.to_string_lossy().replace('\\', "/"))
            .unwrap_or_else(|_| path.to_string_lossy().to_string());

        let content = std::fs::read_to_string(path).unwrap_or_default();
        let (yaml, body) = frontmatter::split(&content).unwrap_or_default();
        let title = title_from_yaml(&yaml).unwrap_or_else(|| fallback_title(path));
        let plain = plain_text(&body);

        transaction
            .execute(
                "INSERT INTO notes_fts (path, title, body) VALUES (?1, ?2, ?3)",
                params![relative, title, plain],
            )
            .map_err(|error| format!("Indexeintrag konnte nicht geschrieben werden: {error}"))?;

        count += 1;
    }

    transaction
        .commit()
        .map_err(|error| format!("Index konnte nicht gespeichert werden: {error}"))?;

    Ok(count)
}

pub fn upsert_note(
    db_path: &Path,
    relative_path: &str,
    title: &str,
    body: &str,
) -> Result<(), String> {
    let connection = open(db_path)?;

    connection
        .execute("DELETE FROM notes_fts WHERE path = ?1", [relative_path])
        .map_err(|error| format!("Alter Indexeintrag konnte nicht entfernt werden: {error}"))?;

    connection
        .execute(
            "INSERT INTO notes_fts (path, title, body) VALUES (?1, ?2, ?3)",
            params![relative_path, title, plain_text(body)],
        )
        .map_err(|error| format!("Indexeintrag konnte nicht geschrieben werden: {error}"))?;

    Ok(())
}

pub fn search(db_path: &Path, query: &str, limit: usize) -> Result<Vec<SearchHit>, String> {
    let expression = match_expression(query);
    if expression.is_empty() {
        return Ok(Vec::new());
    }

    let limit = limit.clamp(1, 50) as i64;
    let connection = open(db_path)?;
    let mut statement = connection
        .prepare(
            "SELECT path, title, snippet(notes_fts, 2, '', '', ' … ', 14)
             FROM notes_fts
             WHERE notes_fts MATCH ?1
             ORDER BY rank
             LIMIT ?2",
        )
        .map_err(|error| format!("Suche konnte nicht vorbereitet werden: {error}"))?;

    let rows = statement
        .query_map(params![expression, limit], |row| {
            Ok(SearchHit {
                path: row.get(0)?,
                title: row.get(1)?,
                snippet: row.get(2)?,
            })
        })
        .map_err(|error| format!("Suche fehlgeschlagen: {error}"))?;

    let mut hits = Vec::new();
    for row in rows {
        hits.push(row.map_err(|error| format!("Suchergebnis fehlerhaft: {error}"))?);
    }

    Ok(hits)
}

fn title_from_yaml(yaml: &str) -> Option<String> {
    let value: serde_yaml_ng::Value = serde_yaml_ng::from_str(yaml).ok()?;
    value
        .get("title")
        .and_then(|title| title.as_str())
        .map(|title| title.to_string())
        .filter(|title| !title.trim().is_empty())
}

fn fallback_title(path: &Path) -> String {
    path.parent()
        .and_then(|parent| parent.file_name())
        .map(|name| name.to_string_lossy().to_string())
        .unwrap_or_else(|| "Notiz".to_string())
}

/// Removes the most common Markdown markers so search snippets read naturally.
fn plain_text(markdown: &str) -> String {
    let mut out = String::with_capacity(markdown.len());

    for line in markdown.lines() {
        let mut line = line.trim_start();
        line = line.trim_start_matches('#').trim_start();
        line = line.trim_start_matches('>').trim_start();

        if line.starts_with("```") {
            continue;
        }

        for marker in ["- [ ] ", "- [x] ", "- [X] ", "- ", "* ", "+ "] {
            if let Some(rest) = line.strip_prefix(marker) {
                line = rest;
                break;
            }
        }

        out.push_str(line);
        out.push('\n');
    }

    for marker in ["**", "__", "`", "*", "_"] {
        out = out.replace(marker, "");
    }

    out
}

/// Builds a safe FTS5 expression: every word becomes a prefix match.
fn match_expression(query: &str) -> String {
    query
        .split_whitespace()
        .map(|token| {
            token
                .chars()
                .filter(|character| {
                    character.is_alphanumeric() || *character == '-' || *character == '_'
                })
                .collect::<String>()
        })
        .filter(|token| !token.is_empty())
        .map(|token| format!("\"{token}\"*"))
        .collect::<Vec<_>>()
        .join(" AND ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn fts5_is_available_and_finds_notes() {
        let directory = tempdir().unwrap();
        let db = directory.path().join(".openstudy/index.sqlite");

        upsert_note(
            &db,
            "2026-WS/al/notiz.md",
            "Vektoren und Räume",
            "Ein Vektorraum ist eine Menge mit Addition.",
        )
        .unwrap();

        let hits = search(&db, "Vektorraum", 10).unwrap();
        assert_eq!(hits.len(), 1);
        assert!(hits[0].snippet.contains("Vektorraum"));
    }

    #[test]
    fn prefix_search_and_empty_query() {
        let directory = tempdir().unwrap();
        let db = directory.path().join("index.sqlite");

        upsert_note(&db, "a/notiz.md", "Matrizen", "Eine Matrix ist rechteckig.").unwrap();

        assert_eq!(search(&db, "Matr", 10).unwrap().len(), 1);
        assert!(search(&db, "   ", 10).unwrap().is_empty());
        assert!(search(&db, "***", 10).unwrap().is_empty());
    }

    #[test]
    fn strips_markdown_for_snippets() {
        let text = plain_text("# Titel\n\nEin **fetter** Text.\n\n- [ ] Aufgabe\n");
        assert!(text.contains("Titel"));
        assert!(text.contains("Ein fetter Text."));
        assert!(!text.contains("**"));
        assert!(!text.contains("- [ ]"));
    }
}
