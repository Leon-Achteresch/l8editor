use super::*;
use crate::ai::agent_prompt::SYSTEM_PROMPT;
use crate::ai::chat_tools::chat_tools;
use crate::ai::guide::GUIDE_PROMPT;
use crate::ai::provider::{Block, Role};
use crate::ai::recipes::{BASICS, EDITING, RECIPES, SCENE_3D};

fn picture(index: usize) -> Message {
    let result = Block::ToolResult { tool_use_id: index.to_string(), content: "y".repeat(5_000), is_error: false, image: Some("AAAA".into()) };
    Message { role: Role::User, content: vec![result] }
}

#[test]
fn the_chat_keeps_its_prompt_tools_and_limits() {
    let chat = Rules::chat(&[]);
    assert_eq!(chat.with_context(Some("Stand".into())), [SYSTEM_PROMPT, BASICS, RECIPES, EDITING, SCENE_3D, GUIDE_PROMPT, "Stand"].join("\n\n"));
    assert_eq!(chat.tools, chat_tools());
    assert_eq!((chat.steps, chat.calls, chat.cli_calls, chat.images, chat.answer_tokens), (24, usize::MAX, 60, 2, 8_192));
    assert_eq!(chat.budget, HistoryBudget { text: 4_000, tool: 300, latest_tool: 300, total: 40_000 });
    assert_eq!((chat.effort, chat.idle, chat.tool_timeout), (None, None, None));
    assert!(chat.context_each_step && !chat.long_answer && chat.own_tools.is_empty());
    assert!((0..60).all(|left| chat.warning(left).is_none()));
    for card in ["draft_issue", "show_steps"] {
        assert!(chat.is_card(card));
    }
    assert!(!chat.is_card("ask_user"));
}

#[test]
fn the_chat_still_sends_whole_results_and_two_pictures() {
    let messages: Vec<Message> = (0..60).map(picture).collect();
    let sent = Rules::chat(&[]).sent(&messages);
    assert_eq!(sent, recent_images(&messages, 2));
    assert!(sent.iter().all(|message| matches!(&message.content[0], Block::ToolResult { content, .. } if content.len() == 5_000)));
}
