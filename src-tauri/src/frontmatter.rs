/// Splits a Markdown file into its YAML frontmatter and body.
///
/// Files without frontmatter are treated as pure Markdown.
pub fn split(content: &str) -> Result<(String, String), String> {
    let content = content.replace("\r\n", "\n");

    if let Some(rest) = content.strip_prefix("---\n") {
        if let Some(position) = rest.find("\n---\n") {
            let yaml = rest[..position].to_string();
            let body = rest[position + 5..].trim_start_matches('\n').to_string();
            return Ok((yaml, body));
        }

        if let Some(yaml) = rest.strip_suffix("\n---") {
            return Ok((yaml.to_string(), String::new()));
        }
    }

    Ok((String::new(), content))
}

/// Joins frontmatter and body back into one Markdown document.
pub fn join(yaml: &str, body: &str) -> String {
    let yaml = yaml.trim_end_matches('\n');
    let body = body.trim_start_matches('\n').trim_end();

    if body.is_empty() {
        format!("---\n{yaml}\n---\n")
    } else {
        format!("---\n{yaml}\n---\n\n{body}\n")
    }
}

#[cfg(test)]
mod tests {
    use super::{join, split};

    #[test]
    fn round_trips_metadata_and_body() {
        let yaml = "title: Vektoren\nslug: 01-vektoren";
        let body = "# Vektoren\n\nEin Vektorraum ist …";
        let file = join(yaml, body);
        let (parsed_yaml, parsed_body) = split(&file).unwrap();

        assert_eq!(parsed_yaml, yaml);
        assert!(parsed_body.starts_with("# Vektoren"));
        assert!(parsed_body.trim_end().ends_with('…'));
    }

    #[test]
    fn accepts_files_without_frontmatter() {
        let (yaml, body) = split("# Nur Text\n").unwrap();
        assert!(yaml.is_empty());
        assert_eq!(body, "# Nur Text\n");
    }

    #[test]
    fn normalises_crlf() {
        let raw = "---\r\ntitle: Test\r\n---\r\n\r\nInhalt";
        let (yaml, body) = split(raw).unwrap();
        assert_eq!(yaml, "title: Test");
        assert_eq!(body, "Inhalt");
    }
}
