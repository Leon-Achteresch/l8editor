use super::{GITHUB_API, REPOSITORY};
use serde::Serialize;
use serde_json::Value;
use std::sync::Mutex;
use std::time::{Duration, Instant};

const TIMEOUT: Duration = Duration::from_secs(8);
const FRESH_FOR: Duration = Duration::from_secs(300);
const PAGE_SIZE: usize = 100;
const MAX_BODY_CHARS: usize = 600;
pub const LIMITED: &str = "GitHub nimmt gerade keine weiteren Abfragen an. Versuch es in einer Stunde noch einmal.";
pub const OFFLINE: &str = "GitHub ist gerade nicht erreichbar.";

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct OpenIssue {
    pub number: u64,
    pub title: String,
    pub url: String,
    pub body: String,
}

#[derive(Default)]
pub struct IssueCache(Mutex<Option<(Instant, Vec<OpenIssue>)>>);

pub fn issue_url(number: u64) -> String {
    format!("https://github.com/{REPOSITORY}/issues/{number}")
}

pub async fn fetch(base: &str, limit: Duration) -> Result<Vec<OpenIssue>, String> {
    let client = reqwest::Client::builder().timeout(limit).user_agent("l8editor").build().map_err(|_| OFFLINE)?;
    let url = format!("{base}/repos/{REPOSITORY}/issues?state=open&sort=created&direction=desc&per_page={PAGE_SIZE}");
    let response = client.get(url).header("accept", "application/vnd.github+json").send().await.map_err(|_| OFFLINE)?;
    let status = response.status().as_u16();
    if status == 403 || status == 429 {
        return Err(LIMITED.into());
    }
    if !crate::ai::http::is_success(status) {
        return Err(OFFLINE.into());
    }
    match crate::ai::http::read_json(response).await {
        Value::Array(entries) => Ok(entries.iter().filter_map(open_issue).collect()),
        _ => Err(OFFLINE.into()),
    }
}

fn open_issue(entry: &Value) -> Option<OpenIssue> {
    if entry.get("pull_request").is_some() {
        return None;
    }
    let number = entry["number"].as_u64()?;
    let title = entry["title"].as_str()?.to_string();
    Some(OpenIssue { number, title, url: issue_url(number), body: entry["body"].as_str().unwrap_or_default().to_string() })
}

fn shortened(issue: OpenIssue) -> OpenIssue {
    OpenIssue { body: issue.body.chars().take(MAX_BODY_CHARS).collect(), ..issue }
}

fn normalized(text: &str) -> String {
    text.replace('\r', "").trim().to_string()
}

pub async fn find_same(base: &str, title: &str, body: &str) -> Result<Option<u64>, String> {
    let issues = fetch(base, TIMEOUT).await?;
    let same = issues.iter().find(|issue| normalized(&issue.title) == normalized(title) && normalized(&issue.body) == normalized(body));
    Ok(same.map(|issue| issue.number))
}

#[tauri::command]
pub async fn feedback_open_issues(cache: tauri::State<'_, IssueCache>) -> Result<Vec<OpenIssue>, String> {
    let known = cache.0.lock().ok().and_then(|cache| cache.clone());
    if let Some((read, issues)) = known
        && read.elapsed() < FRESH_FOR
    {
        return Ok(issues);
    }
    let issues: Vec<OpenIssue> = fetch(GITHUB_API, TIMEOUT).await?.into_iter().map(shortened).collect();
    if let Ok(mut cache) = cache.0.lock() {
        *cache = Some((Instant::now(), issues.clone()));
    }
    Ok(issues)
}

#[cfg(test)]
mod tests {
    use super::super::test_github::{Answer, github};
    use super::*;

    const SHORT: Duration = Duration::from_millis(400);

    fn read(answer: Answer) -> Result<Vec<OpenIssue>, String> {
        tauri::async_runtime::block_on(fetch(&github(vec![answer]).base, SHORT))
    }

    #[test]
    fn open_issues_come_without_pull_requests_and_with_own_links() {
        let list = r#"[{"number":7,"title":"Timeline: Zoom springt","body":null,"html_url":"https://evil.example"},{"number":8,"title":"PR","pull_request":{}},{"title":"ohne Nummer"}]"#;
        let issues = read(Answer::Json("200 OK", list.into())).unwrap();
        assert_eq!(issues.len(), 1);
        assert_eq!(issues[0].url, "https://github.com/Leon-Achteresch/l8editor/issues/7");
        assert_eq!(issues[0].body, "");
    }

    #[test]
    fn the_request_names_neither_the_user_nor_the_report() {
        let server = github(vec![Answer::Json("200 OK", "[]".into())]);
        tauri::async_runtime::block_on(fetch(&server.base, SHORT)).unwrap();
        let request = server.requests.recv().unwrap().to_ascii_lowercase();
        assert!(request.starts_with("get /repos/leon-achteresch/l8editor/issues?state=open&"));
        assert!(request.contains("user-agent: l8editor\r\n") && !request.contains("authorization"));
    }

    #[test]
    fn limits_failures_and_silence_are_told_apart() {
        assert_eq!(read(Answer::Json("403 Forbidden", "{\"message\":\"API rate limit exceeded\"}".into())), Err(LIMITED.into()));
        assert_eq!(read(Answer::Json("429 Too Many Requests", "{}".into())), Err(LIMITED.into()));
        assert_eq!(read(Answer::Json("500 Internal Server Error", "<html>".into())), Err(OFFLINE.into()));
        assert_eq!(read(Answer::Json("200 OK", "{\"kein\":\"Array\"}".into())), Err(OFFLINE.into()));
        assert_eq!(read(Answer::Silence), Err(OFFLINE.into()));
    }

    #[test]
    fn the_same_issue_is_found_despite_other_line_ends() {
        let list = r#"[{"number":9,"title":"Zoom","body":"Zeile 1\r\nZeile 2"}]"#;
        let find = |title: &str, body: &str| {
            let server = github(vec![Answer::Json("200 OK", list.into())]);
            tauri::async_runtime::block_on(find_same(&server.base, title, body)).unwrap()
        };
        assert_eq!(find("Zoom", "Zeile 1\nZeile 2\n"), Some(9));
        assert_eq!(find("Zoom", "Etwas anderes"), None);
    }
}
