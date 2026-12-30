use super::files::{read_json, write_json};
use super::host::StudioHost;
use crate::ai::agent::DECLINED;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::Path;
use std::sync::{Mutex, PoisonError};

const FILE: &str = "consents.json";
pub const KEY: &str = "consents";
static WRITING: Mutex<()> = Mutex::new(());

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Topic {
    GoogleFonts,
    GithubSkills,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Consents {
    pub google_fonts: bool,
    pub github_skills: bool,
}

impl Consents {
    fn of(&mut self, topic: Topic) -> &mut bool {
        match topic {
            Topic::GoogleFonts => &mut self.google_fonts,
            Topic::GithubSkills => &mut self.github_skills,
        }
    }
}

pub fn read(studio: &Path) -> Consents {
    read_json(&studio.join(FILE)).ok().and_then(|found| found.ready()).unwrap_or_default()
}

pub fn set(studio: &Path, topic: Topic, allowed: bool) -> Result<Consents, String> {
    let _writing = WRITING.lock().unwrap_or_else(PoisonError::into_inner);
    let mut consents = read(studio);
    *consents.of(topic) = allowed;
    write_json(&studio.join(FILE), &consents).map(|()| consents)
}

pub async fn given(host: &StudioHost<'_>, topic: Topic, tool: &str, input: &Value) -> Result<bool, String> {
    if *read(&host.root).of(topic) {
        return Ok(true);
    }
    if host.memory.has_refused(topic) {
        return Ok(false);
    }
    match host.ask_first(tool, input).await {
        Ok(()) => set(&host.root, topic, true).map(|_| true),
        Err(error) => {
            host.memory.refuse(topic);
            if error == DECLINED { Ok(false) } else { Err(error) }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_question_is_kept_and_taken_back_on_its_own() {
        let root = tempfile::tempdir().unwrap();
        std::fs::write(root.path().join(FILE), "{\"googleFonts\":true}").unwrap();
        assert_eq!(set(root.path(), Topic::GithubSkills, true).unwrap(), Consents { google_fonts: true, github_skills: true });
        assert_eq!(set(root.path(), Topic::GoogleFonts, false).unwrap(), Consents { google_fonts: false, github_skills: true });
        std::fs::write(root.path().join(FILE), "kaputt").unwrap();
        assert_eq!(read(root.path()), Consents::default());
    }
}
