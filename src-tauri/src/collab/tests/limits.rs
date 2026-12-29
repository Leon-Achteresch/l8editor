use super::attacks::Rogue;
use super::room;
use super::stage::Stage;
use super::support::*;
use super::transfer::sound;
use crate::collab::policy::SHARED;
use crate::l8engine::Engine;
use l8engine_engine::commands::accepted_params;
use l8engine_engine::project::{Node, Project, PropGroup};
use l8engine_engine::{KeyRef, find_command};
use serde_json::{Map, Value, json};
use std::collections::{BTreeMap, BTreeSet};
use std::io::Write;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

const EXTREMES: [f64; 5] = [1e18, -1e18, 80_000.0, 1e6, 1e-9];
const STUCK: Duration = Duration::from_secs(40);
const GIVEN_UP: &str = "takes too long to draw";
const ALLOWED: Duration = Duration::from_secs(12);
const REFERENCES: &[&str] = &[
    "layer",
    "layers",
    "comp",
    "comps",
    "item",
    "items",
    "prop",
    "keys",
    "mask",
    "target",
    "parent",
    "matte",
    "effect",
    "folder",
    "tracks",
    "selected",
    "expectedPlan",
    "expectedPreview",
    "expectedRevision",
    "revision",
    "projectEpoch",
    "profile",
];
const NEVER_RUN: &[&str] = &["layer.style.convertToEditable"];

fn keyed(layer: l8engine_engine::project::LayerId, group: &PropGroup, props: &mut Vec<Value>, keys: &mut Vec<KeyRef>) {
    for node in &group.children {
        match node {
            Node::Group(group) => keyed(layer, group, props, keys),
            Node::Prop(property) if !property.keys.is_empty() => {
                props.push(json!([layer, property.uid]));
                keys.extend(property.keys.iter().map(|key| KeyRef { layer, prop: property.uid, time: key.time }));
            }
            Node::Prop(_) => {}
        }
    }
}

fn everything_selected(project: &Project, comp: &Value) -> Value {
    let (mut props, mut keys, mut layers) = (Vec::new(), Vec::new(), Vec::new());
    for (_, comp) in project.comps().filter(|(id, _)| json!(id) == *comp) {
        for layer in comp.layers.iter() {
            layers.push(layer.id);
            keyed(layer.id, &layer.props, &mut props, &mut keys);
        }
    }
    json!({"active_comp":comp,"selected_layers":layers,"selected_props":props,"selected_keys":keys})
}

fn names(description: &str) -> Vec<(String, Option<String>)> {
    let accepted = accepted_params(description).unwrap_or_default();
    let mut found: Vec<(String, Option<String>)> = Vec::new();
    let mut rest = description;
    while let Some(start) = rest.find(|letter: char| letter.is_ascii_alphabetic()) {
        rest = &rest[start..];
        let end = rest.find(|letter: char| !letter.is_ascii_alphanumeric()).unwrap_or(rest.len());
        let (name, after) = rest.split_at(end);
        rest = after;
        let choice = after.trim_start_matches('?').strip_prefix(':').map(str::trim_start).and_then(|choices| {
            let first = choices.find(|letter: char| !letter.is_ascii_alphanumeric()).unwrap_or(choices.len());
            choices[first..].starts_with('|').then(|| choices[..first].to_string())
        });
        if accepted.iter().any(|known| known == name) && found.iter().all(|(known, _)| known != name) {
            found.push((name.to_string(), choice));
        }
    }
    found
}

fn plain(description: &str) -> Value {
    let mut params: Map<String, Value> = names(description).into_iter().filter_map(|(name, choice)| Some((name, json!(choice?)))).collect();
    for (name, value) in [("path", "transform/scale"), ("effect", BLUR_EFFECT), ("text", "x"), ("name", "x")] {
        if params.contains_key(name) {
            params.insert(name.into(), json!(value));
        }
    }
    Value::Object(params)
}

fn strained(value: &Value, amount: f64) -> Value {
    match value {
        Value::Number(_) => json!(amount),
        Value::Array(values) => values.iter().map(|value| strained(value, amount)).collect(),
        Value::Object(fields) => fields.iter().map(|(name, value)| (name.clone(), strained(value, amount))).collect::<Map<_, _>>().into(),
        other => other.clone(),
    }
}

fn variants(description: &str, base: &Value) -> Vec<Value> {
    let mut all = vec![base.clone()];
    let numbers: Vec<String> =
        names(description).into_iter().filter(|(name, choice)| choice.is_none() && !REFERENCES.contains(&name.as_str())).map(|(name, _)| name).collect();
    for amount in EXTREMES {
        let mut together = base.clone();
        for name in &numbers {
            let mut single = base.clone();
            let value = base.get(name).map_or(json!(amount), |value| strained(value, amount));
            single[name] = value.clone();
            together[name] = value;
            if single != *base {
                all.push(single);
            }
        }
        all.push(together);
    }
    all
}

pub fn restore(engine: &Engine, wanted: &Arc<Project>) {
    let wanted = wanted.clone();
    let restored = engine.with(move |backend| {
        let session = backend.session().unwrap();
        if !Arc::ptr_eq(&session.project, &wanted) {
            session.project = wanted;
            session.bump();
        }
    });
    restored.unwrap().recv().unwrap();
}

#[test]
fn no_allowed_command_can_be_driven_into_endless_work() {
    room::alone();
    let current = Arc::new(Mutex::new((String::new(), Instant::now())));
    let step = current.clone();
    let sweep = std::thread::spawn(move || {
        room::help();
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("Ton.wav");
        sound(&path, 1);
        let host_engine = studio();
        let stage = Stage::build(&host_engine, &path);
        let host = host(&host_engine);
        let clean = project(&host_engine);
        let everything = everything_selected(&clean, &stage.comp);
        let mut rogue = Rogue::enter(&host);
        let (mut slow, mut refused, mut unprepared) = (Vec::new(), BTreeMap::new(), BTreeSet::new());
        let (mut calls, mut worked, mut longest) = (0, 0, (Duration::ZERO, String::new()));
        for command in SHARED {
            let description = find_command(command).unwrap().params;
            let aimed = stage.call(&host_engine, command);
            let base = aimed.as_ref().map_or_else(|| plain(description), |call| call.params.clone());
            let mut attempts: Vec<(Value, bool)> = variants(description, &base).into_iter().map(|params| (params, true)).collect();
            if aimed.is_some() {
                attempts.extend(variants(description, &plain(description)).into_iter().map(|params| (params, false)));
            }
            let (mut ran, mut reason) = (false, None);
            for (index, (mut params, own)) in attempts.into_iter().enumerate() {
                restore(&host_engine, &clean);
                let mut view = everything.clone();
                if own && let Some(call) = stage.call(&host_engine, command) {
                    view = call.view;
                    if index == 0 {
                        params = call.params;
                    }
                    for (command, params) in call.before {
                        let answer = rogue.order(command, params.clone(), view.clone());
                        if let Some(error) = answer.error {
                            unprepared.insert(format!("{command} {params}: {error}"));
                        }
                    }
                }
                let label = format!("{command} {params}");
                let start = Instant::now();
                *step.lock().unwrap() = (label.clone(), start);
                let answer = rogue.order(command, params, view.clone());
                let taken = start.elapsed();
                calls += 1;
                match answer.error {
                    None => {
                        (ran, worked) = (true, worked + 1);
                        *step.lock().unwrap() = (format!("Bild nach {label}"), Instant::now());
                        let drawn = Instant::now();
                        let frame = run(&host_engine, "l8.frame", json!({"time":0.5,"maxSide":480}));
                        must(&host_engine, "l8.snapshot", json!({}));
                        let missing = frame.as_ref().is_err_and(|error| !error.contains(GIVEN_UP));
                        if drawn.elapsed() > ALLOWED || missing {
                            slow.push(format!("Bild nach {label}: {:?} {:?}", drawn.elapsed(), frame.err()));
                        }
                        rogue.order("edit.undo", json!({}), view);
                    }
                    Some(error) => reason = reason.or(Some(error)),
                }
                if taken > ALLOWED {
                    slow.push(format!("{label}: {taken:?}"));
                }
                longest = longest.max((taken, label));
            }
            if !ran {
                refused.insert(*command, reason);
            }
        }
        let report = format!(
            "{} von {} Befehlen ausgeführt ({worked} von {calls} Aufrufen), nur abgelehnt: {refused:#?}\nLängster Aufruf: {longest:?}",
            SHARED.len() - refused.len(),
            SHARED.len()
        );
        let _ = writeln!(std::io::stderr(), "\n{report}");
        assert_eq!(slow, Vec::<String>::new());
        assert_eq!(unprepared, BTreeSet::new());
        assert_eq!(refused.into_keys().collect::<Vec<_>>(), NEVER_RUN);
    });
    while !sweep.is_finished() {
        std::thread::sleep(Duration::from_millis(100));
        let (label, since) = current.lock().unwrap().clone();
        if !label.is_empty() && since.elapsed() > STUCK {
            let _ = writeln!(std::io::stderr(), "\nHÄNGT: {label}");
            std::process::abort();
        }
    }
    sweep.join().unwrap();
}
