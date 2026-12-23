use super::*;
use crate::ai::provider::Role;

fn said(text: &str) -> Vec<Message> {
    vec![Message { role: Role::User, content: vec![Block::Text { text: text.into() }] }]
}

#[test]
fn the_comparison_is_only_offered_with_a_reference() {
    let offered = |history: &[Message]| tools_for(history).iter().any(|tool| tool.name == COMPARE_STYLE_TOOL);
    assert!(!offered(&said("Mach das in dem Stil")));
    assert!(offered(&said(&format!("[Referenzvideo]\n{KEY_LABEL}0123456789ab"))));
    assert_eq!(tools_for(&[]).len(), chat_tools().len());
}
