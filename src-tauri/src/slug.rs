/// Turns a human title into a stable, filesystem friendly slug.
pub fn slugify(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut last_was_dash = true;

    for ch in input.chars() {
        let mapped = match ch {
            'ä' | 'Ä' => Some("ae"),
            'ö' | 'Ö' => Some("oe"),
            'ü' | 'Ü' => Some("ue"),
            'ß' => Some("ss"),
            _ => None,
        };

        if let Some(value) = mapped {
            out.push_str(value);
            last_was_dash = false;
            continue;
        }

        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            last_was_dash = false;
        } else if ch.is_alphabetic() {
            for lower in ch.to_lowercase() {
                out.push(lower);
            }
            last_was_dash = false;
        } else if !last_was_dash {
            out.push('-');
            last_was_dash = true;
        }
    }

    while out.ends_with('-') {
        out.pop();
    }

    if out.len() > 60 {
        out.truncate(60);
        while out.ends_with('-') {
            out.pop();
        }
    }

    if out.is_empty() {
        "eintrag".to_string()
    } else {
        out
    }
}

#[cfg(test)]
mod tests {
    use super::slugify;

    #[test]
    fn handles_german_umlauts() {
        assert_eq!(slugify("Übung: Größen & Räume"), "uebung-groessen-raeume");
        assert_eq!(slugify("Ärger über Öl"), "aerger-ueber-oel");
    }

    #[test]
    fn collapses_noise_and_trims() {
        assert_eq!(slugify("  Lineare   Algebra I!  "), "lineare-algebra-i");
        assert_eq!(slugify("***"), "eintrag");
    }
}
