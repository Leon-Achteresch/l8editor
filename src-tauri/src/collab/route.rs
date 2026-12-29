use super::guest::Guest;
use super::policy::{Place, place};
use crate::l8engine::Engine;
use serde_json::{Value, json};

const UPDATE: &str = "l8.editorUpdate";
const LOOK: &str = "project.summary";

pub fn call(
    engine: &Engine,
    guest: &Guest,
    command: String,
    mut params: Value,
    direct: impl FnOnce(String, Value) -> Result<Value, String>,
) -> Result<Value, String> {
    let update = command == UPDATE;
    let (inner, arguments) =
        if update { (params["command"].as_str().unwrap_or_default().to_owned(), params["params"].clone()) } else { (command.clone(), params.clone()) };
    let outcome = match place(&inner, &arguments) {
        Place::Local => return direct(command, params),
        Place::Refused(reason) => Err(reason.to_owned()),
        Place::Shared => guest.order(engine, inner, arguments),
    };
    if !update {
        return outcome;
    }
    params["command"] = json!(LOOK);
    params["params"] = json!({});
    let mut response = direct(command, params)?;
    if let Err(error) = outcome {
        response["error"] = json!(error);
        response["commandSucceeded"] = json!(false);
    }
    Ok(response)
}
