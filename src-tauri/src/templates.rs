//! Subject-specific note templates for school and university lectures.

/// Returns the Markdown skeleton for a lecture template id.
pub fn template_body(template: Option<&str>) -> String {
    match template {
        Some("math") => "## Merksatz\n\n\n## Formel\n\n$$\n\n$$\n\n## Beispiel\n\n\n## So geht man vor\n\n1. \n".to_string(),
        Some("language") => "## Regel\n\n\n## Beispiele\n\n- \n\n## Vokabeln\n\n| Wort | Bedeutung | Beispielsatz |\n| --- | --- | --- |\n|  |  |  |\n\n## Fehler, die ich machen würde\n\n".to_string(),
        Some("science") => "## Begriff\n\n\n## Ursache\n\n\n## Wirkung\n\n\n## Beispiel\n\n".to_string(),
        Some("coding") => "## Idee\n\n\n## Code\n\n```\n\n```\n\n## Übung\n\n".to_string(),
        _ => String::new(),
    }
}

/// Default tags for a lecture template.
pub fn template_tags(template: Option<&str>) -> Vec<String> {
    let tags: &[&str] = match template {
        Some("math") => &["formel", "definition"],
        Some("language") => &["vokabeln", "regel"],
        Some("science") => &["definition"],
        Some("coding") => &["code"],
        _ => &[],
    };
    tags.iter().map(|value| value.to_string()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returns_skeletons_and_tags() {
        assert!(template_body(Some("math")).contains("## Formel"));
        assert!(template_body(Some("language")).contains("## Vokabeln"));
        assert!(template_body(Some("science")).contains("## Ursache"));
        assert!(template_body(Some("coding")).contains("## Code"));
        assert!(template_body(None).is_empty());
        assert_eq!(template_tags(Some("math")), vec!["formel", "definition"]);
        assert!(template_tags(None).is_empty());
    }
}
