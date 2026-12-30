use super::*;

fn style(name: &str, instructions: &str) -> Style {
    Style { name: name.into(), instructions: instructions.into(), ..Style::default() }
}

#[test]
fn builtin_styles_are_complete_and_different() {
    let styles = builtin();
    assert!((6..=8).contains(&styles.len()));
    let mut palettes: Vec<&str> = styles.iter().filter_map(|style| style.instructions.lines().find(|line| line.starts_with("Palette:"))).collect();
    palettes.sort_unstable();
    palettes.dedup();
    assert_eq!(palettes.len(), styles.len());
    for style in &styles {
        assert!(style.builtin && valid_id(&style.id).is_ok() && !style.description.is_empty(), "{}", style.id);
        for part in ["Palette:", "Schrift:", "Bewegung:", "Übergänge:", "Untertitel:", "Tempo:"] {
            assert!(style.instructions.contains(part), "{} {part}", style.id);
        }
        assert!(style.instructions.chars().count() < 2_000, "{}", style.id);
    }
}

#[test]
fn own_styles_are_saved_changed_and_deleted() {
    let root = tempfile::tempdir().unwrap();
    let made = save(root.path(), style("  Mein Look ", "Alles blau")).unwrap();
    assert_eq!((made.name.as_str(), made.builtin), ("Mein Look", false));
    let changed = save(root.path(), Style { instructions: "Alles rot".into(), builtin: true, ..made.clone() }).unwrap();
    assert_eq!((&changed.id, changed.builtin), (&made.id, false));
    let own: Vec<Style> = list(root.path()).into_iter().filter(|style| !style.builtin).collect();
    assert_eq!(own, [changed]);
    std::fs::write(root.path().join(FOLDER).join("kaputt.json"), "{").unwrap();
    assert_eq!(list(root.path()).len(), builtin().len() + 1);
    delete(root.path(), &made.id).unwrap();
    delete(root.path(), &made.id).unwrap();
    assert_eq!(list(root.path()), builtin());
}

#[test]
fn builtin_styles_stay_and_bad_ones_are_refused() {
    let root = tempfile::tempdir().unwrap();
    let id = builtin()[0].id.clone();
    assert_eq!(delete(root.path(), &id), Err(FIXED.into()));
    let copy = save(root.path(), Style { id: id.clone(), ..style("Kopie", "Text") }).unwrap();
    assert_ne!(copy.id, id);
    assert!(save(root.path(), style(" ", "Text")).is_err());
    assert!(save(root.path(), style("Name", " ")).is_err());
    assert!(save(root.path(), style("Name", &"x".repeat(MAX_INSTRUCTIONS + 1))).is_err());
    assert!(delete(root.path(), "../styles").is_err());
    let odd = save(root.path(), Style { id: "../../weg".into(), image: Some("https://example.com/a.png".into()), ..style(&"ü".repeat(200), "Text") }).unwrap();
    assert_eq!((odd.name.chars().count(), odd.image), (MAX_NAME, None));
}
