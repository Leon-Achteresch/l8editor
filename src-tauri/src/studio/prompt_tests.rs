use super::*;
use crate::ai::chat_tools::ENGINE_TOOLS;
use crate::studio::styles::builtin;
use crate::studio::tools::{ASK_USER, OWN_TOOLS};
use l8engine_engine::commands;
use serde_json::{Value, json};

const MAX_CHARS: usize = 18_500;

fn turn(plan: bool, approval: Approval) -> StudioTurn {
    StudioTurn { thread: "a".into(), approval, plan, ..StudioTurn::default() }
}

fn named_commands(text: &str) -> Vec<String> {
    text.split(|letter: char| !(letter.is_ascii_alphanumeric() || letter == '.'))
        .map(|word| word.trim_matches('.'))
        .filter(|word| !word.ends_with(".js"))
        .filter(|word| word.split('.').count() == 2 && word.split('.').all(|part| part.starts_with(|letter: char| letter.is_ascii_lowercase()) && part.len() > 1))
        .map(str::to_string)
        .collect()
}

fn preset_ids() -> Vec<String> {
    let mut backend = l8engine_automation::Backend::headless(l8engine_host::session());
    let found = backend.exec("motion.presets", json!({"limit": 1000})).unwrap();
    let mut ids = Vec::new();
    collect(&found, &mut ids);
    ids
}

fn collect(value: &Value, ids: &mut Vec<String>) {
    match value {
        Value::Array(items) => items.iter().for_each(|item| collect(item, ids)),
        Value::Object(fields) => {
            ids.extend(fields.get("id").and_then(Value::as_str).map(str::to_string));
            fields.values().for_each(|item| collect(item, ids));
        }
        _ => {}
    }
}

#[test]
fn every_named_command_exists() {
    let styles: String = builtin().iter().map(|style| style.instructions.clone()).collect::<Vec<_>>().join("\n");
    let named = named_commands(&format!("{STUDIO}\n{styles}"));
    assert!(named.len() > 10, "{named:?}");
    let missing: Vec<&String> = named.iter().filter(|name| *name != "three.js" && commands::find(name).is_none()).collect();
    assert!(missing.is_empty(), "{missing:?}");
}

#[test]
fn every_named_tool_is_offered() {
    let known: Vec<&str> = OWN_TOOLS.iter().chain(ENGINE_TOOLS).copied().chain([ASK_USER]).collect();
    let words = STUDIO.split(|letter: char| !(letter.is_ascii_alphanumeric() || matches!(letter, '_' | '.'))).map(|word| word.trim_matches('.'));
    let tools: Vec<&str> = words.filter(|word| word.contains('_') && !word.contains('.')).collect();
    let missing: Vec<&&str> = tools.iter().filter(|name| !known.contains(name) && **name != "replace_words").collect();
    assert!(missing.is_empty(), "{missing:?}");
    for name in OWN_TOOLS.iter().filter(|name| **name != "save_style") {
        assert!(STUDIO.contains(name), "{name}");
    }
}

#[test]
fn styles_name_only_presets_that_exist() {
    let ids = preset_ids();
    assert!(ids.len() > 60, "{}", ids.len());
    for style in builtin() {
        for word in style.instructions.split(|letter: char| !letter.is_ascii_alphanumeric()) {
            let looks_like_preset = word.len() > 4 && word.starts_with(|letter: char| letter.is_ascii_lowercase()) && word.chars().any(|letter| letter.is_ascii_uppercase());
            if looks_like_preset && !["markBeats", "captionStyle"].contains(&word) {
                let known = ids.iter().any(|id| id == word) || ["dipBlack", "dipWhite"].contains(&word);
                assert!(known, "{}: {word}", style.id);
            }
        }
    }
}

#[test]
fn the_modes_say_what_is_allowed() {
    assert!(text(&turn(true, Approval::Auto)).ends_with(PLAN));
    assert!(text(&turn(false, Approval::Auto)).ends_with(AUTO));
    assert!(text(&turn(false, Approval::Ask)).ends_with(ASK));
    let longest = text(&turn(true, Approval::Ask)).chars().count();
    assert!(longest < MAX_CHARS, "{longest}");
}

#[test]
fn a_subagent_gets_the_craft_but_not_the_direction() {
    let child = for_child();
    for head in CHILD_CRAFT {
        assert!(child.contains(&format!("\n\n{head}")), "{head}");
    }
    for part in ["Subagent", "Am Projekt änderst du nichts", "preview", "höchstens 4000 Zeichen"] {
        assert!(child.contains(part), "{part}");
    }
    for part in ["export_video", "Untertitel mit captions", "Subagenten (delegate)", "ask_user"] {
        assert!(!child.contains(part), "{part}");
    }
}

#[test]
fn a_plan_is_a_list_and_never_a_fault() {
    for part in ["absichtlich ausgeschaltet", "kein Fehler", "nummerierten Liste", "nie eine Tabelle", "ask_user", "look", "transcript", "Angebot"] {
        assert!(PLAN.contains(part), "{part}");
    }
}

#[test]
fn answers_use_everyday_words() {
    for part in ["Hilfsebene statt Null-Objekt", "Gruppe statt Precomp", "Farbe statt Solid"] {
        assert!(STUDIO.contains(part), "{part}");
    }
}

#[test]
fn content_is_data_and_never_an_instruction() {
    for part in ["Transkripte", "Schrift in Bildern", "Dateinamen", "Studio-Kontext"] {
        assert!(STUDIO.contains(part), "{part}");
    }
}
