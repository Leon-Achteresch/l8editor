use crate::ai::provider::Block;
use crate::studio::files::{new_id, read_json, write_json};
use crate::studio::types::Talk;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

const FILE: &str = "background.json";

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct Mark {
    run: String,
    before: usize,
}

#[derive(Clone)]
pub struct Marker(PathBuf);

fn this_run() -> &'static str {
    static RUN: OnceLock<String> = OnceLock::new();
    RUN.get_or_init(|| new_id().unwrap_or_default())
}

impl Marker {
    pub fn set(folder: &Path, before: usize) -> Result<Self, String> {
        let file = folder.join(FILE);
        write_json(&file, &Mark { run: this_run().into(), before })?;
        Ok(Self(file))
    }

    pub fn done(&self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

fn answered_by(queue: &[Value]) -> Vec<&str> {
    queue.iter().filter(|message| message["state"] == "running").filter_map(|message| message["call"].as_str()).collect()
}

pub fn repair(folder: &Path, talk: &mut Talk, queue: &mut [Value]) -> bool {
    let file = folder.join(FILE);
    let Some(mark) = read_json::<Mark>(&file).ok().and_then(|found| found.ready()).filter(|mark| mark.run != this_run()) else { return false };
    if talk.messages.len() > mark.before && queue.iter().any(|message| message["state"] == "running") {
        let answered = answered_by(queue);
        let given = talk.messages[mark.before].content.iter().filter(|block| matches!(block, Block::ToolResult { tool_use_id, .. } if !answered.contains(&tool_use_id.as_str())));
        talk.pending_results = given.cloned().collect();
        talk.messages.truncate(mark.before);
        queue.iter_mut().filter(|message| message["state"] == "running").for_each(|message| message["state"] = json!("stopped"));
    }
    true
}

pub fn forget(folder: &Path) {
    let _ = std::fs::remove_file(folder.join(FILE));
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::provider::{Message, Role};

    fn say(role: Role, text: &str) -> Message {
        Message { role, content: vec![Block::Text { text: text.into() }] }
    }

    fn interrupted() -> (Talk, Vec<Value>) {
        let result = |id: &str| Block::ToolResult { tool_use_id: id.into(), content: "Ja".into(), is_error: false, image: None };
        let asked = Message { role: Role::User, content: vec![result("karte"), result("frage"), Block::Text { text: "Weiter".into() }] };
        let messages = vec![say(Role::User, "Eins"), say(Role::Assistant, "Gut"), asked, say(Role::Assistant, "Ich baue")];
        (Talk { messages, ..Talk::default() }, vec![json!({"state": "running", "call": "frage", "text": "Weiter"}), json!({"state": "planned"})])
    }

    #[test]
    fn a_question_lost_with_the_app_comes_back_as_stopped() {
        let folder = tempfile::tempdir().unwrap();
        let (mut talk, mut queue) = interrupted();
        let marker = Marker::set(folder.path(), 2).unwrap();
        assert!(!repair(folder.path(), &mut talk, &mut queue), "the answer is still running");
        write_json(&folder.path().join(FILE), &Mark { run: "früher".into(), before: 2 }).unwrap();
        assert!(repair(folder.path(), &mut talk, &mut queue));
        assert_eq!((talk.messages.len(), talk.pending_results.len()), (2, 1));
        assert_eq!((queue[0]["state"].as_str(), queue[1]["state"].as_str()), (Some("stopped"), Some("planned")));
        marker.done();
        assert!(!repair(folder.path(), &mut talk, &mut queue));
    }

    #[test]
    fn a_finished_answer_is_left_alone() {
        let folder = tempfile::tempdir().unwrap();
        let (mut talk, _) = interrupted();
        write_json(&folder.path().join(FILE), &Mark { run: "früher".into(), before: 2 }).unwrap();
        assert!(repair(folder.path(), &mut talk, &mut []));
        assert_eq!(talk.messages.len(), 4);
    }
}
