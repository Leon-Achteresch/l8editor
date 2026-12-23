use super::github_cli::{self, Failure, Kind, SEND_TIMEOUT};
use super::issues::{find_same, issue_url};
use super::GITHUB_API;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;

const SETTLE: Duration = Duration::from_secs(2);
const RUNNING: &str = "Die Meldung wird schon gesendet.";
const UNCHECKED: &str = "Es ließ sich nicht prüfen, ob dein früherer Versuch schon angekommen ist. Versuch es später noch einmal.";
const MISSING: &str = "Die GitHub-CLI wurde nicht gefunden. Öffne die Meldung stattdessen auf GitHub.";

#[derive(Clone, Copy, Debug, PartialEq)]
enum Progress {
    Running,
    Sent(u64),
}

#[derive(Default)]
pub struct Submissions(Mutex<HashMap<String, Progress>>);

impl Submissions {
    fn begin(&self, id: &str) -> Result<Option<u64>, String> {
        let mut known = self.0.lock().map_err(|_| RUNNING.to_string())?;
        match known.get(id).copied() {
            Some(Progress::Running) => Err(RUNNING.into()),
            Some(Progress::Sent(number)) => Ok(Some(number)),
            None => {
                known.insert(id.to_string(), Progress::Running);
                Ok(None)
            }
        }
    }

    fn finish(&self, id: &str, sent: Option<u64>) {
        if let Ok(mut known) = self.0.lock() {
            match sent {
                Some(number) => known.insert(id.to_string(), Progress::Sent(number)),
                None => known.remove(id),
            };
        }
    }
}

#[derive(Clone, Debug, Deserialize, PartialEq)]
pub struct Text {
    pub title: String,
    pub body: String,
}

pub struct Report {
    pub id: String,
    pub kind: Kind,
    pub text: Text,
    pub earlier: Option<Text>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Delivery {
    pub url: Option<String>,
    pub found_earlier: bool,
}

pub struct Route<'a> {
    pub program: &'a [String],
    pub api: &'a str,
    pub limit: Duration,
    pub settle: Duration,
}

pub async fn send(submissions: &Submissions, route: Route<'_>, report: &Report) -> Result<Delivery, String> {
    let delivered = |number: u64, found_earlier| Delivery { url: Some(issue_url(number)), found_earlier };
    if let Some(number) = submissions.begin(&report.id)? {
        return Ok(delivered(number, false));
    }
    let outcome = deliver(&route, report).await;
    submissions.finish(&report.id, outcome.as_ref().ok().map(|(number, _)| *number));
    match outcome {
        Ok((number, found_earlier)) => Ok(delivered(number, found_earlier)),
        Err(Failure::Unknown) => Ok(Delivery { url: None, found_earlier: false }),
        Err(Failure::Refused(message)) => Err(message),
    }
}

async fn deliver(route: &Route<'_>, report: &Report) -> Result<(u64, bool), Failure> {
    if let Some(earlier) = &report.earlier
        && let Some(number) = find_same(route.api, &earlier.title, &earlier.body).await.map_err(|_| Failure::Refused(UNCHECKED.into()))?
    {
        return Ok((number, earlier != &report.text));
    }
    let Text { title, body } = &report.text;
    let sent = match github_cli::create(route.program, report.kind, title, body, route.limit).await {
        Err(Failure::Unknown) => {
            tokio::time::sleep(route.settle).await;
            find_same(route.api, title, body).await.ok().flatten().ok_or(Failure::Unknown)
        }
        outcome => outcome,
    };
    sent.map(|number| (number, false))
}

#[tauri::command]
pub async fn feedback_cli_ready() -> bool {
    match github_cli::installed().await {
        Some(program) => github_cli::signed_in(&program).await,
        None => false,
    }
}

#[tauri::command]
pub async fn feedback_send(submissions: tauri::State<'_, Submissions>, id: String, kind: Kind, text: Text, earlier: Option<Text>) -> Result<Delivery, String> {
    if id.is_empty() || text.title.trim().is_empty() || text.body.trim().is_empty() {
        return Err("Titel und Beschreibung fehlen.".into());
    }
    let program = github_cli::installed().await.ok_or(MISSING)?;
    let route = Route { program: &program, api: GITHUB_API, limit: SEND_TIMEOUT, settle: SETTLE };
    send(&submissions, route, &Report { id, kind, text, earlier }).await
}

#[cfg(test)]
mod tests {
    use super::super::test_github::{Answer, github};
    use super::super::{fake_gh, issues};
    use super::*;
    use serde_json::json;

    const TITLE: &str = "Zoom springt 🎬";
    const BODY: &str = "### Beschreibung\nÄrger mit \"Anführungszeichen\" & 🎬\n";
    const NOWHERE: &str = "http://127.0.0.1:9";

    fn text(body: &str) -> Text {
        Text { title: TITLE.into(), body: body.into() }
    }

    fn attempt(submissions: &Submissions, scenario: &str, api: &str, earlier: Option<Text>) -> Result<Delivery, String> {
        let program = fake_gh::program(scenario);
        let limit = if scenario == "silent" { Duration::from_secs(2) } else { Duration::from_secs(20) };
        let route = Route { program: &program, api, limit, settle: Duration::ZERO };
        let report = Report { id: "a".into(), kind: Kind::Bug, text: text(BODY), earlier };
        tauri::async_runtime::block_on(send(submissions, route, &report))
    }

    fn sent(number: u64, found_earlier: bool) -> Result<Delivery, String> {
        Ok(Delivery { url: Some(issue_url(number)), found_earlier })
    }

    fn listed(body: &str) -> Answer {
        Answer::Json("200 OK", json!([{"number": 77, "title": TITLE, "body": body}]).to_string())
    }

    #[test]
    fn sending_twice_creates_one_issue() {
        let submissions = Submissions::default();
        assert_eq!(attempt(&submissions, "success", NOWHERE, None), sent(41, false));
        assert_eq!(attempt(&submissions, "refused", NOWHERE, None), sent(41, false));
        let running = Submissions::default();
        assert_eq!(running.begin("a"), Ok(None));
        assert_eq!(attempt(&running, "success", NOWHERE, None), Err(RUNNING.into()));
    }

    #[test]
    fn a_refusal_or_limit_can_be_retried() {
        let submissions = Submissions::default();
        assert_eq!(attempt(&submissions, "refused", NOWHERE, None), Err(github_cli::REFUSED.into()));
        assert_eq!(attempt(&submissions, "limit", NOWHERE, None), Err(issues::LIMITED.into()));
        assert_eq!(attempt(&submissions, "success", NOWHERE, None), sent(41, false));
    }

    #[test]
    fn after_silence_the_issue_is_looked_up_before_it_is_sent_again() {
        let submissions = Submissions::default();
        assert_eq!(attempt(&submissions, "silent", &github(vec![listed(BODY)]).base, None), sent(77, false));
        let submissions = Submissions::default();
        let unclear = Ok(Delivery { url: None, found_earlier: false });
        assert_eq!(attempt(&submissions, "silent", NOWHERE, None), unclear);
        assert_eq!(attempt(&submissions, "success", NOWHERE, Some(text(BODY))), Err(UNCHECKED.into()));
        assert_eq!(attempt(&submissions, "success", &github(vec![listed(BODY)]).base, Some(text(BODY))), sent(77, false));
    }

    #[test]
    fn an_earlier_version_that_arrived_is_not_sent_again_after_a_change() {
        let earlier = Some(text("Alter Text"));
        assert_eq!(attempt(&Submissions::default(), "success", &github(vec![listed("Alter Text")]).base, earlier.clone()), sent(77, true));
        let empty = github(vec![Answer::Json("200 OK", "[]".into())]);
        assert_eq!(attempt(&Submissions::default(), "success", &empty.base, earlier), sent(41, false));
    }
}
