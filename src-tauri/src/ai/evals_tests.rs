use super::*;
use crate::ai::profiles::ProfileId;

const TASK_COUNT: usize = 53;
const RECORDED_MODEL: &str = "recorded";

fn block_on<T>(future: impl std::future::Future<Output = T>) -> T {
    tauri::async_runtime::block_on(future)
}

fn tasks() -> Vec<EvalTask> {
    load_tasks(&task_dir()).unwrap()
}

#[test]
fn recorded_answers_solve_every_task() {
    let tasks = tasks();
    assert_eq!(tasks.len(), TASK_COUNT);
    let outcomes: Vec<Outcome> = tasks.iter().map(|task| block_on(evaluate(&mut Replay::new(&task.recording), RECORDED_MODEL, task))).collect();
    publish("recorded", &report("Agenten-Evals (Aufnahmen)", &outcomes));
    let failed: Vec<&Outcome> = outcomes.iter().filter(|outcome| !outcome.deviations.is_empty() || outcome.tool_errors > 0).collect();
    assert!(failed.is_empty(), "{failed:#?}");
}

#[test]
fn an_agent_that_does_nothing_fails_every_task() {
    let idle = vec![vec![Block::Text { text: "Erledigt.".into() }]];
    for task in tasks() {
        let outcome = block_on(evaluate(&mut Replay::new(&idle), RECORDED_MODEL, &task));
        assert!(!outcome.deviations.is_empty(), "{} besteht ohne Änderung", task.id);
    }
}

#[test]
fn task_ids_are_unique() {
    let mut ids: Vec<String> = tasks().into_iter().map(|task| task.id).collect();
    ids.sort();
    ids.dedup();
    assert_eq!(ids.len(), TASK_COUNT);
}

#[test]
fn the_report_names_each_task_with_its_result() {
    let outcomes = vec![
        Outcome { id: "a".into(), deviations: Vec::new(), tool_errors: 1 },
        Outcome { id: "b".into(), deviations: vec!["get_comp {}/width: erwartet 1080, gefunden 1920".into()], tool_errors: 0 },
    ];
    let text = report("Evals", &outcomes);
    assert!(text.contains("1 von 2 Aufgaben bestanden."));
    assert!(text.contains("| a | bestanden | 1 |"));
    assert!(text.contains("| b | Abweichung: get_comp {}/width: erwartet 1080, gefunden 1920 | 0 |"));
}

#[test]
fn numbers_match_within_tolerance_and_structures_exactly() {
    assert!(close(&serde_json::json!([100.0004, 50]), &serde_json::json!([100, 50])));
    assert!(!close(&serde_json::json!([100, 50, 0]), &serde_json::json!([100, 50])));
    assert!(!close(&serde_json::json!({"a": 1, "b": 2}), &serde_json::json!({"a": 1})));
    assert!(!close(&serde_json::json!("1"), &serde_json::json!(1)));
}

#[test]
#[ignore = "ruft ein echtes Modell auf: L8_EVAL_PROFILE und L8_EVAL_MODEL setzen"]
fn live_model_solves_every_task() {
    let profile: ProfileId = serde_json::from_value(Value::String(std::env::var("L8_EVAL_PROFILE").unwrap_or_else(|_| "anthropic".into()))).unwrap();
    let model_name = std::env::var("L8_EVAL_MODEL").unwrap_or_else(|_| "claude-sonnet-5-5".into());
    let only = std::env::var("L8_EVAL_TASK").ok();
    let folder = output_dir();
    std::fs::create_dir_all(&folder).unwrap();
    let mut outcomes = Vec::new();
    for task in tasks().into_iter().filter(|task| only.as_ref().is_none_or(|id| *id == task.id)) {
        let endpoint = block_on(crate::ai::chat::endpoint(profile)).unwrap();
        let mut model = LiveModel { endpoint, transcript: Vec::new() };
        outcomes.push(block_on(evaluate(&mut model, &model_name, &task)));
        std::fs::write(folder.join(format!("{}.recording.json", task.id)), serde_json::to_vec_pretty(&model.transcript).unwrap()).unwrap();
    }
    publish("live", &report(&format!("Agenten-Evals ({model_name})"), &outcomes));
    assert!(outcomes.iter().all(|outcome| outcome.deviations.is_empty()));
}
