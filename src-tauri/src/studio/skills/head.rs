#[derive(Clone, Debug, Default, PartialEq)]
pub struct Head {
    pub name: String,
    pub description: String,
    pub license: Option<String>,
}

fn unquoted(value: &str) -> String {
    let value = value.trim();
    let inner = |quote: char| value.strip_prefix(quote)?.strip_suffix(quote);
    if let Some(text) = inner('"') {
        return text.replace("\\\"", "\"").replace("\\n", " ").replace("\\\\", "\\");
    }
    inner('\'').map_or_else(|| value.split(" #").next().unwrap_or_default().trim().to_string(), |text| text.replace("''", "'"))
}

pub fn visible(text: &str) -> String {
    let plain: String = text.chars().map(|letter| if letter.is_control() || crate::studio::names::is_invisible(letter) { ' ' } else { letter }).collect();
    plain.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn read(text: &str) -> Option<Head> {
    let text = text.replace("\r\n", "\n");
    let (block, _) = text.strip_prefix("---\n")?.split_once("\n---")?;
    let lines: Vec<&str> = block.lines().collect();
    let field = |key: &str| {
        let at = lines.iter().position(|line| line.strip_prefix(key).is_some_and(|rest| rest.starts_with(':')))?;
        let first = lines[at][key.len() + 1..].trim();
        let more: Vec<&str> = lines[at + 1..].iter().take_while(|line| line.is_empty() || line.starts_with([' ', '\t'])).map(|line| line.trim()).collect();
        let is_block = first.is_empty() || first.starts_with(['>', '|']);
        let value = if is_block { more.join(" ") } else { [first].into_iter().chain(more).collect::<Vec<_>>().join(" ") };
        Some(visible(&unquoted(&value))).filter(|value| !value.is_empty())
    };
    Some(Head { name: field("name")?, description: field("description")?, license: field("license") })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_head_is_read_in_every_usual_spelling() {
        let plain = read("---\r\nname: licht\r\ndescription: \"Setzt \\\"warmes\\\" Licht\"\r\nlicense: MIT # frei\r\n---\r\n# Licht").unwrap();
        assert_eq!(plain, Head { name: "licht".into(), description: "Setzt \"warmes\" Licht".into(), license: Some("MIT".into()) });
        let folded = read("---\ndescription: >-\n  Erste Zeile\n  zweite Zeile\nmetadata:\n  name: falsch\nname: 'it''s'\n---\n").unwrap();
        assert_eq!((folded.name.as_str(), folded.description.as_str(), folded.license), ("it's", "Erste Zeile zweite Zeile", None));
        assert_eq!(read("---\nname: a\ndescription: Eins\n  zwei\u{202e}\u{200b} drei\n---\n").unwrap().description, "Eins zwei drei");
        for broken in ["# Kein Kopf", "---\nname: a\n---\n", "---\nname: a\ndescription: b\n", "---\ndescription: b\n---\n", ""] {
            assert_eq!(read(broken), None, "{broken}");
        }
    }
}
