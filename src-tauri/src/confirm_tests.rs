use super::*;
use serde_json::json;
use std::cell::RefCell;

const LONG: Duration = Duration::from_secs(5);

fn ask_and_answer(confirmations: &Confirmations, approve: Option<bool>, timeout: Duration) -> (Answer, Option<ConfirmRequest>) {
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
    assert_eq!(approved, Answer::Approved);
    let request = request.unwrap();
    assert_eq!(request.tool, "save_project");
    assert_eq!(request.args, json!({"path": "/p.ecproj"}));
    assert!(!confirmations.answer(&request.id, true));
}

#[test]
fn a_rejection_declines_and_silence_expires() {
    let confirmations = Confirmations::default();
    assert_eq!(ask_and_answer(&confirmations, Some(false), LONG).0, Answer::Declined);
    let (approved, request) = ask_and_answer(&confirmations, None, Duration::from_millis(20));
    assert_eq!(approved, Answer::Expired);
    let request = request.unwrap();
    assert_eq!(request.expires_in_ms, 20);
    assert!(!confirmations.answer(&request.id, true));
}

#[test]
fn a_request_nobody_can_see_is_declined() {
    let confirmations = Confirmations::default();
    let args = json!({});
    let approved = tauri::async_runtime::block_on(confirmations.ask("run_script", &args, LONG, |_| {
        Err("Kein Fenster".into())
    }));
    assert_eq!(approved, Answer::Declined);
    assert!(confirmations.pending.lock().unwrap().is_empty());
}
