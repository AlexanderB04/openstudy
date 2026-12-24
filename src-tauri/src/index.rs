use std::collections::{BTreeSet, HashSet};
use std::path::{Component, Path, PathBuf};

use rusqlite::types::Value;
use rusqlite::{Connection, params, params_from_iter};
use walkdir::WalkDir;

use crate::frontmatter;
use crate::model::{NoteMeta, NoteRef, SearchFilters, SearchHit};

/// Opens the search index and makes sure the FTS5 table exists.
pub fn open(db_path: &Path) -> Result<Connection, String> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|error| format!("Indexordner konnte nicht angelegt werden: {error}"))?;
    }

    let connection = Connection::open(db_path)
        .map_err(|error| format!("Index konnte nicht geöffnet werden: {error}"))?;

    let version: i64 = connection
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .unwrap_or(0);

    if version < 2 {
        connection
            .execute_batch("DROP TABLE IF EXISTS notes_fts;")
            .map_err(|error| format!("Alter Suchindex konnte nicht ersetzt werden: {error}"))?;
    }

    connection
        .execute_batch(
            "PRAGMA journal_mode = WAL;
             CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
                 path UNINDEXED,
                 title,
                 body,
                 tags,
                 program UNINDEXED,
                 semester UNINDEXED,
                 course UNINDEXED,
                 updated UNINDEXED,
                 tokenize = 'unicode61 remove_diacritics 2'
             );
             CREATE TABLE IF NOT EXISTS links (
                 source TEXT NOT NULL,
                 target TEXT NOT NULL,
                 PRIMARY KEY (source, target)
             );
             CREATE INDEX IF NOT EXISTS links_target ON links (target);
             PRAGMA user_version = 2;",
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
    transaction
        .execute("DELETE FROM links", [])
        .map_err(|error| format!("Linkindex konnte nicht geleert werden: {error}"))?;

    let mut count = 0;
    let mut notes: Vec<(String, String)> = Vec::new();

    for entry in WalkDir::new(root)
        .follow_links(false)
        .into_iter()
        .filter_entry(|entry| entry.file_name() != ".openstudy")
        .filter_map(Result::ok)
    {
        if !entry.file_type().is_file() || !entry.file_name().to_string_lossy().ends_with(".md") {
            continue;
        }

        let file_name = entry.file_name().to_string_lossy().to_string();
        if matches!(
            file_name.as_str(),
            "semester.md" | "kurs.md" | "notizbuch.md" | "aufgaben.md"
        ) {
            continue;
        }

        let path = entry.path();
        let relative = path
            .strip_prefix(root)
            .map(|value| value.to_string_lossy().replace('\\', "/"))
            .unwrap_or_else(|_| path.to_string_lossy().to_string());

        let content = std::fs::read_to_string(path).unwrap_or_default();
        let (yaml, body) = frontmatter::split(&content).unwrap_or_default();
        let meta: Option<NoteMeta> = serde_yaml_ng::from_str(&yaml).ok();

        let title = meta
            .as_ref()
            .map(|value| value.title.clone())
            .filter(|value| !value.trim().is_empty())
            .or_else(|| title_from_yaml(&yaml))
            .unwrap_or_else(|| fallback_title(path));
        let tags = meta
            .as_ref()
            .map(|value| value.tags.clone())
            .unwrap_or_default();
        let updated = meta
            .as_ref()
            .map(|value| value.updated.clone())
            .unwrap_or_default();

        let parts: Vec<&str> = relative.split('/').collect();
        let program = meta
            .as_ref()
            .map(|value| value.program.clone())
            .filter(|value| !value.is_empty())
            .or_else(|| {
                if matches!(parts.first(), Some(&"studium") | Some(&"schule")) {
                    parts.get(1).map(|value| value.to_string())
                } else {
                    None
                }
            })
            .unwrap_or_default();
        let semester = meta
            .as_ref()
            .map(|value| value.semester.clone())
            .filter(|value| !value.is_empty())
            .or_else(|| {
                if matches!(parts.first(), Some(&"studium") | Some(&"schule")) {
                    parts.get(2).map(|value| value.to_string())
                } else {
                    None
                }
            })
            .unwrap_or_default();
        let course = meta
            .as_ref()
            .map(|value| value.course.clone())
            .filter(|value| !value.is_empty())
            .or_else(|| {
                if matches!(parts.first(), Some(&"studium") | Some(&"schule")) {
                    parts.get(3).map(|value| value.to_string())
                } else {
                    None
                }
            })
            .unwrap_or_default();

        let plain = plain_text(&body);
        let tag_text = tags_to_index(&tags);

        transaction
            .execute(
                "INSERT INTO notes_fts
                 (path, title, body, tags, program, semester, course, updated)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    relative, title, plain, tag_text, program, semester, course, updated
                ],
            )
            .map_err(|error| format!("Indexeintrag konnte nicht geschrieben werden: {error}"))?;

        notes.push((relative, body));
        count += 1;
    }

    let known: HashSet<&str> = notes.iter().map(|(path, _)| path.as_str()).collect();
    for (source, body) in &notes {
        for target in extract_links(source, body) {
            if !known.contains(target.as_str()) {
                continue;
            }
            transaction
                .execute(
                    "INSERT OR IGNORE INTO links (source, target) VALUES (?1, ?2)",
                    params![source, target],
                )
                .map_err(|error| format!("Link konnte nicht indexiert werden: {error}"))?;
        }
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
    tags: &[String],
    program: &str,
    semester: &str,
    course: &str,
    updated: &str,
) -> Result<(), String> {
    let connection = open(db_path)?;

    connection
        .execute("DELETE FROM notes_fts WHERE path = ?1", [relative_path])
        .map_err(|error| format!("Alter Indexeintrag konnte nicht entfernt werden: {error}"))?;

    connection
        .execute(
            "INSERT INTO notes_fts
             (path, title, body, tags, program, semester, course, updated)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                relative_path,
                title,
                plain_text(body),
                tags_to_index(tags),
                program,
                semester,
                course,
                updated
            ],
        )
        .map_err(|error| format!("Indexeintrag konnte nicht geschrieben werden: {error}"))?;

    connection
        .execute("DELETE FROM links WHERE source = ?1", [relative_path])
        .map_err(|error| format!("Alte Links konnten nicht entfernt werden: {error}"))?;

    for target in extract_links(relative_path, body) {
        let exists: bool = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM notes_fts WHERE path = ?1)",
                [&target],
                |row| row.get(0),
            )
            .map_err(|error| format!("Linkziel konnte nicht geprüft werden: {error}"))?;

        if exists {
            connection
                .execute(
                    "INSERT OR IGNORE INTO links (source, target) VALUES (?1, ?2)",
                    params![relative_path, target],
                )
                .map_err(|error| format!("Link konnte nicht indexiert werden: {error}"))?;
        }
    }

    Ok(())
}

/// Returns the notes that link to `relative_path`.
pub fn backlinks(db_path: &Path, relative_path: &str) -> Result<Vec<NoteRef>, String> {
    let connection = open(db_path)?;
    let mut statement = connection
        .prepare(
            "SELECT notes_fts.path, notes_fts.title
             FROM links
             JOIN notes_fts ON notes_fts.path = links.source
             WHERE links.target = ?1
             ORDER BY notes_fts.title",
        )
        .map_err(|error| format!("Backlinks konnten nicht vorbereitet werden: {error}"))?;

    let rows = statement
        .query_map([relative_path], |row| {
            Ok(NoteRef {
                path: row.get(0)?,
                title: row.get(1)?,
            })
        })
        .map_err(|error| format!("Backlinks fehlgeschlagen: {error}"))?;

    let mut refs = Vec::new();
    for row in rows {
        refs.push(row.map_err(|error| format!("Backlink fehlerhaft: {error}"))?);
    }

    Ok(refs)
}

pub fn search(
    db_path: &Path,
    query: &str,
    limit: usize,
    filters: &SearchFilters,
) -> Result<Vec<SearchHit>, String> {
    let has_query = !query.trim().is_empty();
    let expression = if has_query {
        match_expression(query)
    } else {
        String::new()
    };

    let mut clauses: Vec<String> = Vec::new();
    let mut values: Vec<Value> = Vec::new();

    if has_query {
        if expression.is_empty() {
            return Ok(Vec::new());
        }
        clauses.push("notes_fts MATCH ?".to_string());
        values.push(Value::Text(expression));
    }

    for (field, option) in [
        ("program", &filters.program),
        ("semester", &filters.semester),
        ("course", &filters.course),
    ] {
        if let Some(value) = option.as_ref().filter(|value| !value.trim().is_empty()) {
            clauses.push(format!("{field} = ?"));
            values.push(Value::Text(value.trim().to_string()));
        }
    }

    if let Some(tag) = filters
        .tag
        .as_ref()
        .filter(|value| !value.trim().is_empty())
    {
        let cleaned: String = tag
            .chars()
            .filter(|character| {
                character.is_alphanumeric() || *character == '-' || *character == '_'
            })
            .collect::<String>()
            .to_lowercase();

        if !cleaned.is_empty() {
            clauses.push("tags LIKE ?".to_string());
            values.push(Value::Text(format!("%|{cleaned}|%")));
        }
    }

    if clauses.is_empty() {
        return Ok(Vec::new());
    }

    let snippet = if has_query {
        "snippet(notes_fts, 2, '', '', ' … ', 14)"
    } else {
        "substr(body, 1, 160)"
    };
    let order = if has_query { "rank" } else { "updated DESC" };

    let sql = format!(
        "SELECT path, title, {snippet}, tags, program, semester, course, updated
         FROM notes_fts
         WHERE {}
         ORDER BY {order}
         LIMIT ?",
        clauses.join(" AND ")
    );

    let limit = limit.clamp(1, 50) as i64;
    values.push(Value::Integer(limit));

    let connection = open(db_path)?;
    let mut statement = connection
        .prepare(&sql)
        .map_err(|error| format!("Suche konnte nicht vorbereitet werden: {error}"))?;

    let rows = statement
        .query_map(params_from_iter(values), |row| {
            Ok(SearchHit {
                path: row.get(0)?,
                title: row.get(1)?,
                snippet: row.get(2)?,
                tags: tags_from_index(row.get(3)?),
                program: row.get(4)?,
                semester: row.get(5)?,
                course: row.get(6)?,
                updated: row.get(7)?,
            })
        })
        .map_err(|error| format!("Suche fehlgeschlagen: {error}"))?;

    let mut hits = Vec::new();
    for row in rows {
        hits.push(row.map_err(|error| format!("Suchergebnis fehlerhaft: {error}"))?);
    }

    Ok(hits)
}

pub fn list_tags(db_path: &Path) -> Result<Vec<String>, String> {
    let connection = open(db_path)?;
    let mut statement = connection
        .prepare("SELECT tags FROM notes_fts")
        .map_err(|error| format!("Tags konnten nicht gelesen werden: {error}"))?;

    let rows = statement
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|error| format!("Tags konnten nicht gelesen werden: {error}"))?;

    let mut tags = BTreeSet::new();
    for row in rows {
        let value = row.map_err(|error| format!("Tag fehlerhaft: {error}"))?;
        for tag in tags_from_index(value) {
            tags.insert(tag);
        }
    }

    Ok(tags.into_iter().collect())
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

fn tags_to_index(tags: &[String]) -> String {
    let mut values: Vec<String> = tags
        .iter()
        .map(|tag| tag.trim().to_lowercase())
        .filter(|tag| !tag.is_empty())
        .collect();

    values.sort();
    values.dedup();

    if values.is_empty() {
        String::new()
    } else {
        format!("|{}|", values.join("|"))
    }
}

fn tags_from_index(value: String) -> Vec<String> {
    value
        .trim_matches('|')
        .split('|')
        .filter(|tag| !tag.is_empty())
        .map(|tag| tag.to_string())
        .collect()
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
/// Extracts relative Markdown links and resolves them against the source note.
fn extract_links(source: &str, body: &str) -> Vec<String> {
    let source_dir = Path::new(source).parent().unwrap_or_else(|| Path::new(""));
    let mut links = Vec::new();
    let mut rest = body;

    while let Some(position) = rest.find("](") {
        let after = &rest[position + 2..];
        let Some(end) = after.find(')') else {
            break;
        };
        let href = after[..end].trim();
        rest = &after[end + 1..];

        if href.is_empty()
            || href.starts_with("http://")
            || href.starts_with("https://")
            || href.starts_with("mailto:")
            || href.starts_with('#')
            || href.starts_with('/')
        {
            continue;
        }

        let href = href.split('#').next().unwrap_or(href);
        if !href.ends_with(".md") {
            continue;
        }

        let target = normalize_path(source_dir.join(href.replace("%20", " ")));
        links.push(target.to_string_lossy().replace('\\', "/"));
    }

    links.sort();
    links.dedup();
    links
}

fn normalize_path(path: PathBuf) -> PathBuf {
    let mut normalized = PathBuf::new();

    for component in path.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                normalized.pop();
            }
            Component::Normal(part) => normalized.push(part),
            Component::RootDir | Component::Prefix(_) => {}
        }
    }

    normalized
}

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

    fn insert_note(db: &Path, path: &str, title: &str, body: &str) {
        upsert_note(
            db,
            path,
            title,
            body,
            &[],
            "",
            "",
            "",
            "2026-12-01T00:00:00+01:00",
        )
        .unwrap();
    }

    fn search_default(db: &Path, query: &str) -> Vec<SearchHit> {
        search(db, query, 10, &SearchFilters::default()).unwrap()
    }

    #[test]
    fn fts5_is_available_and_finds_notes() {
        let directory = tempdir().unwrap();
        let db = directory.path().join(".openstudy/index.sqlite");

        insert_note(
            &db,
            "2026-WS/al/notiz.md",
            "Vektoren und Räume",
            "Ein Vektorraum ist eine Menge mit Addition.",
        );

        let hits = search_default(&db, "Vektorraum");
        assert_eq!(hits.len(), 1);
        assert!(hits[0].snippet.contains("Vektorraum"));
    }

    #[test]
    fn prefix_search_and_empty_query() {
        let directory = tempdir().unwrap();
        let db = directory.path().join("index.sqlite");

        insert_note(&db, "a/notiz.md", "Matrizen", "Eine Matrix ist rechteckig.");

        assert_eq!(search_default(&db, "Matr").len(), 1);
        assert!(search_default(&db, "   ").is_empty());
        assert!(search_default(&db, "***").is_empty());
    }

    #[test]
    fn search_filters_by_programme_semester_course_and_tag() {
        let directory = tempdir().unwrap();
        let db = directory.path().join("index.sqlite");

        upsert_note(
            &db,
            "studium/bsc/wise-2026/course/notiz.md",
            "Vektoren",
            "Ein Vektorraum ist eine Menge.",
            &["definition".to_string(), "klausur".to_string()],
            "bsc",
            "wise-2026",
            "course",
            "2026-12-01T10:00:00+01:00",
        )
        .unwrap();

        upsert_note(
            &db,
            "persoenlich/alltag/ideen.md",
            "Ideen",
            "Ein Vektorraum als Metapher.",
            &["alltag".to_string()],
            "",
            "",
            "",
            "2026-12-02T10:00:00+01:00",
        )
        .unwrap();

        let hits = search(
            &db,
            "Vektorraum",
            10,
            &SearchFilters {
                program: Some("bsc".to_string()),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].program, "bsc");
        assert_eq!(hits[0].tags, vec!["definition", "klausur"]);

        let hits = search(
            &db,
            "",
            10,
            &SearchFilters {
                tag: Some("alltag".to_string()),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].title, "Ideen");

        let tags = list_tags(&db).unwrap();
        assert!(tags.contains(&"definition".to_string()));
        assert!(tags.contains(&"alltag".to_string()));
    }

    #[test]
    fn strips_markdown_for_snippets() {
        let text = plain_text("# Titel\n\nEin **fetter** Text.\n\n- [ ] Aufgabe\n");
        assert!(text.contains("Titel"));
        assert!(text.contains("Ein fetter Text."));
        assert!(!text.contains("**"));
        assert!(!text.contains("- [ ]"));
    }

    #[test]
    fn indexes_relative_backlinks() {
        let directory = tempdir().unwrap();
        let db = directory.path().join("index.sqlite");

        insert_note(&db, "a/01/notiz.md", "Erste", "Inhalt");
        insert_note(
            &db,
            "a/02/notiz.md",
            "Zweite",
            "Siehe [Erste](../01/notiz.md) und [Extern](https://example.org).",
        );

        let refs = backlinks(&db, "a/01/notiz.md").unwrap();
        assert_eq!(refs.len(), 1);
        assert_eq!(refs[0].title, "Zweite");
    }
}
