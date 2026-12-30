use super::*;
use crate::ai::provider::{Block, Role};
use serde_json::Value;

fn turn(plan: bool) -> StudioTurn {
    serde_json::from_value(json!({"thread": "a", "approval": "ask", "effort": "high", "plan": plan})).unwrap()
}

fn names(rules: &Rules) -> Vec<String> {
    rules.tools.iter().map(|tool| tool.name.clone()).collect()
}

#[test]
fn the_interface_type_is_understood() {
    let read = |value: Value| serde_json::from_value::<StudioTurn>(value);
    assert_eq!(turn(false).effort, Some(Effort::High));
    let auto = read(json!({"thread": "a", "approval": "auto", "effort": null, "plan": false})).unwrap();
    assert_eq!((auto.approval, auto.effort), (Approval::Auto, None));
    assert!(read(json!({"thread": "a", "approval": "immer", "plan": false})).is_err());
}

#[test]
fn a_plan_only_gets_reading_tools() {
    let plan = names(&rules(&[], &turn(true)));
    for name in ["look", "transcript", "check_video", "tasks", "ask_user", "get_project", "list_fonts", "render_preview"] {
        assert!(plan.contains(&name.to_string()), "{name}");
    }
    for name in ["rough_cut", "captions", "add_graphic", "export_video", "save_style", "command_run", "command_batch", "set_property", "undo"] {
        assert!(!plan.contains(&name.to_string()), "{name}");
    }
    assert!(names(&rules(&[], &turn(false))).len() > plan.len() + 8);
}

#[test]
fn a_subagent_gets_looking_tools_and_no_way_to_insert() {
    let child = child_rules(&[], &turn(false));
    let mut given = names(&child);
    given.sort();
    let mut known: Vec<String> = CHILD_TOOLS.iter().map(ToString::to_string).collect();
    known.sort();
    assert_eq!(given, known);
    assert!(!child.is_card(ASK_USER) && child.effort == Some(Effort::High) && child.calls < MAX_CALLS);
    let scene = child.tools.iter().find(|tool| tool.name == CODE_SCENE).unwrap();
    assert_eq!(scene.input_schema["properties"]["action"]["enum"], json!(CHILD_ACTIONS));
    assert!(!scene.input_schema.to_string().contains("render"));
}

#[test]
fn limits_are_higher_than_in_the_chat() {
    let studio = rules(&[], &turn(false));
    assert_eq!((studio.steps, studio.calls, studio.cli_calls, studio.images), (250, 250, 250, 12));
    assert_eq!(studio.idle, Some(Duration::from_secs(900)));
    assert!(studio.tool_timeout.unwrap() > APPROVAL_TIME && APPROVAL_TIME == Duration::from_secs(540));
    assert_eq!(studio.effort, Some(Effort::High));
    assert!(studio.is_card(ASK_USER) && !studio.is_card("draft_issue"));
}

#[test]
fn a_long_answer_keeps_recent_pictures_and_results_only() {
    let studio = rules(&[], &turn(false));
    let result = |index: usize| Message {
        role: Role::User,
        content: vec![Block::ToolResult { tool_use_id: index.to_string(), content: "x".repeat(3_000), is_error: false, image: Some("AAAA".into()) }],
    };
    let mut messages = vec![Message { role: Role::User, content: vec![Block::Text { text: "Los".into() }] }];
    messages.extend((0..90).map(result));
    let sent = studio.sent(&messages);
    assert_eq!(sent.len(), messages.len());
    let blocks: Vec<(usize, bool)> = sent[1..].iter().map(|message| match &message.content[0] {
        Block::ToolResult { content, image, .. } => (content.len(), image.is_some()),
        _ => (0, false),
    }).collect();
    let pictures = blocks.iter().filter(|(_, image)| *image).count();
    assert!((6..=12).contains(&pictures), "{pictures}");
    assert!(blocks[89].1 && blocks[89].0 == 3_000 && blocks[0].0 < 700);
    messages.push(result(90));
    let next = studio.sent(&messages);
    let same = sent.iter().zip(&next).filter(|(a, b)| a == b).count();
    assert!(same >= sent.len() - 6, "earlier messages stay equal for the cache: {same}");
}

#[test]
fn a_program_reads_long_answers_to_questions_and_more_of_the_past() {
    let studio = rules(&[], &turn(false));
    let long = "Welche Farbe?: ".to_string() + &"Rot ".repeat(400);
    let say = |role: Role, text: String| Message { role, content: vec![Block::Text { text }] };
    let history = [
        say(Role::User, "Anfang ".repeat(900)),
        Message { role: Role::Assistant, content: vec![Block::ToolUse { id: "q".into(), name: ASK_USER.into(), input: json!({"questions": []}) }] },
        Message { role: Role::User, content: vec![Block::ToolResult { tool_use_id: "q".into(), content: long.clone(), is_error: false, image: None }] },
    ];
    let sent = crate::ai::cli::conversation::prompt_by(&studio, &history);
    assert!(sent.ends_with(&format!("[Ergebnis von ask_user: {long}]")), "an answered question is no interruption");
    assert!(sent.contains(&"Anfang ".repeat(890)));
    let chat = crate::ai::cli::conversation::prompt_by(&Rules::chat(&history), &history);
    assert!(chat.len() < sent.len() && chat.contains(crate::ai::cli::conversation::CONTINUE));
}
