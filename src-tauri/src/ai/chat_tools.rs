use super::glossary::explain_term_tool;
use super::guide::{SHOW_STEPS_TOOL, show_steps};
use super::provider::Tool;
use l8engine_automation::tools;
use serde_json::{Value, json};

pub const DRAFT_ISSUE_TOOL: &str = "draft_issue";
const CARD_TOOLS: &[&str] = &[DRAFT_ISSUE_TOOL, SHOW_STEPS_TOOL];
const AREAS: &str = include_str!("../../../src/features/feedback/lib/areas.json");

pub const ENGINE_TOOLS: &[&str] = &[
    "command_list",
    "describe_command",
    "command_run",
    "command_batch",
    "get_project",
    "get_comp",
    "get_layer",
    "get_property",
    "set_property",
    "add_keyframe",
    "add_effect",
    "list_effects",
    "list_fonts",
    "render_preview",
    "undo",
];

pub fn is_card(name: &str) -> bool {
    CARD_TOOLS.contains(&name)
}

fn offered_names(description: &str) -> String {
    description.replace("execute_command", "command_run").replace("list_commands", "command_list")
}

pub fn chat_tools() -> Vec<Tool> {
    ENGINE_TOOLS
        .iter()
        .filter_map(|name| tools::find(name))
        .map(|tool| Tool {
            name: tool.name.to_string(),
            description: offered_names(tool.description),
            input_schema: tool.input_schema(),
        })
        .chain([explain_term_tool(), draft_issue(), show_steps()])
        .collect()
}

fn draft_issue() -> Tool {
    Tool {
        name: DRAFT_ISSUE_TOOL.to_string(),
        description: "Zeigt dem Nutzer eine ausgefüllte Meldung für genau ein Problem oder einen Wunsch. Der Nutzer ändert sie bei Bedarf, sendet sie selbst ab oder verwirft sie; das Ergebnis kommt als Tool-Resultat zurück. App-Version, System, Projektgröße und Fehlermeldungen ergänzt l8editor.".to_string(),
        input_schema: json!({
            "type": "object",
            "properties": {
                "kind": {"type": "string", "enum": ["bug", "idea"], "description": "bug: etwas geht nicht. idea: etwas fehlt oder soll anders sein."},
                "title": {"type": "string", "maxLength": 80, "description": "<Bereich>: <Kern>"},
                "area": {"type": "string", "enum": areas()},
                "description": {"type": "string", "description": "Zwei bis fünf Sätze. Bei Wünschen: Ziel und Nutzen."},
                "steps": {"type": "array", "items": {"type": "string"}, "description": "Nur bei bug: Schritte zum Nachstellen, ohne Nummern. Leer, wenn unbekannt."},
                "expected": {"type": "string", "description": "Nur bei bug: was der Nutzer erwartet hat."},
                "actual": {"type": "string", "description": "Nur bei bug: was stattdessen passiert."}
            },
            "required": ["kind", "title", "area", "description"]
        }),
    }
}

fn areas() -> Value {
    serde_json::from_str(AREAS).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn descriptions_only_mention_tools_the_chat_offers() {
        for tool in chat_tools() {
            assert!(!tool.description.contains("execute_command") && !tool.description.contains("list_commands"), "{}", tool.name);
        }
    }

    #[test]
    fn a_report_names_its_area_from_the_list_the_form_uses() {
        let schema = draft_issue().input_schema;
        let areas = schema["properties"]["area"]["enum"].as_array().unwrap();
        assert!(areas.len() > 5 && areas.iter().any(|area| area == "Sonstiges"));
    }

    #[test]
    fn every_offered_tool_exists_once() {
        let mut names: Vec<String> = chat_tools().into_iter().map(|tool| tool.name).collect();
        let offered = ENGINE_TOOLS.len() + CARD_TOOLS.len() + 1;
        assert_eq!(names.len(), offered);
        names.sort();
        names.dedup();
        assert_eq!(names.len(), offered);
    }
}
