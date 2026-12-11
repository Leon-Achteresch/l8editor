use super::*;
use serde_json::json;
use std::cell::RefCell;

const LONG: Duration = Duration::from_secs(5);

fn ask_and_answer(confirmations: &Confirmations, approve: Option<bool>, timeout: Duration) -> (bool, Option<ConfirmRequest>) {
    let announced = RefCell::new(None);
    let args = json!({"path": "/p.ecproj"});
    let approved = tauri::async_runtime::block_on(async {
        let ask = confirmations.ask("save_project", &args, timeout, |request| {
            announced.replace(Some(request.clone()));
            Ok(())
        });
        let answer = async {
            tokio::task::yield_now().await;
            if let (Some(approve), Some(request)) = (approve, announced.borrow().as_ref()) {
                assert!(confirmations.answer(&request.id, approve));
            }
        };
        tokio::join!(ask, answer).0
    });
    (approved, announced.into_inner())
}

#[test]
fn an_approval_lets_the_tool_run() {
    let confirmations = Confirmations::default();
    let (approved, request) = ask_and_answer(&confirmations, Some(true), LONG);
    assert!(approved);
    let request = request.unwrap();
    assert_eq!(request.tool, "save_project");
    assert_eq!(request.args, json!({"path": "/p.ecproj"}));
    assert!(!confirmations.answer(&request.id, true));
}

#[test]
fn a_rejection_or_silence_declines() {
    let confirmations = Confirmations::default();
    assert!(!ask_and_answer(&confirmations, Some(false), LONG).0);
    let (approved, request) = ask_and_answer(&confirmations, None, Duration::from_millis(20));
    assert!(!approved);
    assert!(!confirmations.answer(&request.unwrap().id, true));
}

#[test]
fn a_request_nobody_can_see_is_declined() {
    let confirmations = Confirmations::default();
    let args = json!({});
    let approved = tauri::async_runtime::block_on(confirmations.ask("run_script", &args, LONG, |_| {
        Err("Kein Fenster".into())
    }));
    assert!(!approved);
    assert!(confirmations.pending.lock().unwrap().is_empty());
}
