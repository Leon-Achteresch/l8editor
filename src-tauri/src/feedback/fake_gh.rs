use serde_json::{Value, json};
use std::io::Read;

const SCENARIO: &str = "L8_FAKE_GH";

pub fn program(scenario: &str) -> Vec<String> {
    [std::env::current_exe().unwrap().to_string_lossy().into_owned()]
        .into_iter()
        .chain(["--exact", "--ignored", "--nocapture", "feedback::fake_gh::fake_gh", "--"].map(String::from))
        .chain([format!("{SCENARIO}={scenario}")])
        .collect()
}

fn fail(message: &str) -> ! {
    eprintln!("{message}");
    std::process::exit(1);
}

#[test]
#[ignore = "wird von den Tests als GitHub-CLI gestartet"]
fn fake_gh() {
    let args: Vec<String> = std::env::args().collect();
    let Some(scenario) = args.iter().find_map(|arg| arg.strip_prefix(&format!("{SCENARIO}="))) else { return };
    if args.iter().any(|arg| arg == "auth") {
        std::process::exit(i32::from(scenario == "signed-out"));
    }
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input).unwrap();
    let issue: Value = serde_json::from_str(&input).unwrap();
    assert!(args.windows(2).any(|pair| pair == ["--method", "POST"]) && args.iter().any(|arg| arg == "repos/Leon-Achteresch/l8editor/issues"));
    match scenario {
        "success" => {
            assert_eq!(issue["title"], "Zoom springt 🎬");
            assert_eq!(issue["body"], "### Beschreibung\nÄrger mit \"Anführungszeichen\" & 🎬\n");
            assert_eq!(issue["labels"], json!(["bug"]));
            println!("\n{}", json!({"number": 41, "html_url": "https://github.com/Leon-Achteresch/l8editor/issues/41"}));
        }
        "refused" => fail("gh: Issues are disabled for this repo (HTTP 410)"),
        "signed-out" => fail("To get started with GitHub CLI, please run:  gh auth login"),
        "limit" => fail("gh: You have exceeded a secondary rate limit. (HTTP 403)"),
        "offline" => fail("error connecting to api.github.com\ncheck your internet connection"),
        "silent" => std::thread::sleep(std::time::Duration::from_secs(60)),
        other => panic!("{other}"),
    }
}
