use super::input::{list, text};
use serde_json::Value;

const MAX_TASKS: usize = 20;
const MAX_QUESTIONS: usize = 3;
const MAX_OPTIONS: usize = 6;
const STATES: [&str; 3] = ["open", "active", "done"];

pub fn run(input: &Value) -> Result<String, String> {
    let tasks = list(input, "tasks");
    if tasks.is_empty() || tasks.len() > MAX_TASKS {
        return Err(format!("tasks braucht 1 bis {MAX_TASKS} Aufgaben und immer die ganze Liste."));
    }
    let mut counts = [0; STATES.len()];
    for task in tasks {
        let state = text(task, "state").and_then(|state| STATES.iter().position(|known| *known == state));
        let (Some(_), Some(state)) = (text(task, "title"), state) else {
            return Err("Jede Aufgabe braucht title und state (open, active oder done).".into());
        };
        counts[state] += 1;
    }
    if counts[1] > 1 {
        return Err("Höchstens eine Aufgabe kann active sein.".into());
    }
    Ok(format!("{} von {} erledigt.", counts[2], tasks.len()))
}

pub fn check_questions(input: &Value) -> Result<(), String> {
    let questions = list(input, "questions");
    if questions.is_empty() || questions.len() > MAX_QUESTIONS {
        return Err(format!("ask_user braucht 1 bis {MAX_QUESTIONS} Fragen."));
    }
    for question in questions {
        let options = list(question, "options");
        let plain = options.iter().all(|option| option.as_str().is_some_and(|option| !option.trim().is_empty()));
        if text(question, "question").is_none() || !plain || !(2..=MAX_OPTIONS).contains(&options.len()) {
            return Err(format!("Jede Frage braucht question und 2 bis {MAX_OPTIONS} kurze Antworten als Text in options."));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_task_list_is_checked_and_counted() {
        let task = |title: &str, state: &str| json!({"title": title, "state": state});
        assert_eq!(run(&json!({"name": "x".repeat(300), "tasks": [task("A", "open")]})).unwrap(), "0 von 1 erledigt.");
        assert_eq!(run(&json!({"tasks": [task("Sichten", "done"), task("Schneiden", "active"), task("Prüfen", "open")]})).unwrap(), "1 von 3 erledigt.");
        for wrong in [json!({}), json!({"tasks": []}), json!({"tasks": [task("", "open")]}), json!({"tasks": [task("A", "fertig")]}), json!({"tasks": vec![task("A", "active"); 2]}), json!({"tasks": vec![task("A", "open"); 21]})] {
            assert!(run(&wrong).is_err(), "{wrong}");
        }
    }

    #[test]
    fn questions_need_answers_to_click() {
        let question = json!({"question": "Welches Format?", "options": ["9:16", "16:9"]});
        assert_eq!(check_questions(&json!({"questions": [question]})), Ok(()));
        assert!(check_questions(&json!({"questions": vec![question.clone(); 4]})).is_err());
        for wrong in [json!({"question": "Was?"}), json!({"question": "", "options": ["a", "b"]}), json!({"question": "Was?", "options": ["a"]}), json!({"question": "Was?", "options": [{"label": "a"}, "b"]})] {
            assert!(check_questions(&json!({"questions": [wrong]})).is_err());
        }
    }
}
