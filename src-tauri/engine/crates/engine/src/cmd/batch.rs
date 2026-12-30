//! `engine.batch`: run several commands in one call, as one undo step, with later steps able to
//! use what earlier ones returned (`"$1.layer"` is step 1's `layer` result). Agents build a
//! layer, animate it and style it in one round trip; a failing step rolls everything back.

use std::cell::Cell;
use std::sync::Arc;

use serde_json::{Value, json};

use super::{CommandSpec, always, bad, str_p};
use crate::{EngineError, Result, Services, Session};

/// Commands that can't run inside a batch (they nest batches), besides the commands that run
/// scripts ([`super::scripts::RUNS_SCRIPTS`]).
const NOT_IN_BATCH: &[&str] = &["engine.batch", "text.importSrt", "anim.applyPeakPattern", "variants.queue"];

const MAX_INSERTED: usize = 1_000_000;

fn size(v: &Value) -> usize {
    match v {
        Value::String(s) => 1 + s.len(),
        Value::Array(a) => 1 + a.iter().map(size).sum::<usize>(),
        Value::Object(o) => 1 + o.iter().map(|(k, x)| k.len() + size(x)).sum::<usize>(),
        _ => 1,
    }
}

/// Resolve a `$N` / `$N.key.0.key` reference against the results so far.
fn reference(s: &str, results: &[Value]) -> Option<Result<Value>> {
    let rest = s.strip_prefix('$')?;
    let mut parts = rest.split('.');
    let n: usize = parts.next()?.parse().ok()?;
    let path: Vec<&str> = parts.collect();
    if path.iter().any(|p| p.is_empty() || !p.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')) {
        return None;
    }
    let Some(mut v) = n.checked_sub(1).and_then(|i| results.get(i)) else {
        return Some(Err(bad("engine.batch", format!("`{s}` refers to step {n}, but only {} step(s) ran before", results.len()))));
    };
    for p in &path {
        let next = match (v, p.parse::<usize>()) {
            (Value::Array(a), Ok(i)) => a.get(i),
            (Value::Object(o), _) => o.get(*p),
            _ => None,
        };
        match next {
            Some(x) => v = x,
            None => return Some(Err(bad("engine.batch", format!("`{s}`: step {n} returned {v}, which has no `{p}`")))),
        }
    }
    Some(Ok(v.clone()))
}

/// Replace every `$N…` string in `v` (recursively) with the referenced result.
fn substitute(v: &Value, literal: &[Value], results: &[Value], services: &dyn Services, inserted: &Cell<usize>) -> Result<Value> {
    Ok(match v {
        Value::String(s) => match reference(s, results) {
            Some(r) => {
                let r = r?;
                if !services.allows_reference(&r) {
                    return Err(bad("engine.batch", format!("`{s}` names a file: give its path instead")));
                }
                inserted.set(inserted.get() + size(&r));
                if inserted.get() > MAX_INSERTED {
                    return Err(bad("engine.batch", "the steps insert too much from earlier results; use fewer or smaller `$` references"));
                }
                r
            }
            None => v.clone(),
        },
        Value::Array(a) => Value::Array(a.iter().map(|x| substitute(x, literal, results, services, inserted)).collect::<Result<_>>()?),
        Value::Object(o) => {
            let field = |(k, x): (&String, &Value)| {
                let value = if literal.iter().any(|name| name == k) { x.clone() } else { substitute(x, literal, results, services, inserted)? };
                Ok((k.clone(), value))
            };
            Value::Object(o.iter().map(field).collect::<Result<_>>()?)
        }
        _ => v.clone(),
    })
}

/// `engine.batch`: runs `steps` (`[{command|id, params?}]`) as engine commands, substituting
/// `$N` / `$N.key.0` strings in each step's params with earlier results, and returns
/// `{steps, results}`. A step with `literalParams: true` preserves strings verbatim.
///
/// Nested batches/imports and script-running commands are refused inside a batch. Successful
/// steps are folded into one undo step named `label` (default "Batch"). With the default
/// `atomic: true`, a failing step restores the project, history and editor state, drops the
/// events the batch published, sanitizes the editor against the failing intermediate state (so
/// no pre-batch IME token is revived) and keeps the higher process IME revision; with
/// `atomic: false` the steps before the failure stay applied. Either way the error names the
/// failing step and command.
fn batch(s: &mut Session, p: &Value) -> Result<Value> {
    let batching = std::mem::replace(&mut s.agents.batching, true);
    let result = run_steps(s, p);
    s.agents.batching = batching;
    result
}

fn run_steps(s: &mut Session, p: &Value) -> Result<Value> {
    let steps = p.get("steps").and_then(Value::as_array).ok_or_else(|| bad("engine.batch", "missing `steps`: [{command, params?}, …]"))?.clone();
    let label = str_p(p, "label").unwrap_or("Batch").to_string();
    let atomic = p.get("atomic").and_then(Value::as_bool).unwrap_or(true);
    let (project, history, state) = (s.project.clone(), s.history.clone(), s.state.clone());
    // Rolled-back steps may have queued events (an `OpenComp`, a Toast) for the state that is
    // about to be dropped: the UI must not act on them.
    let event_mark = s.events.len();
    let mut results: Vec<Value> = Vec::with_capacity(steps.len());
    let inserted = Cell::new(0);
    for (i, step) in steps.iter().enumerate() {
        let run = |s: &mut Session, results: &[Value]| -> Result<Value> {
            if s.tracking_cancelled() {
                return Err(EngineError::Cancelled);
            }
            if let Some(guard) = &s.edit_guard {
                guard(&s.project, &s.project).map_err(EngineError::Other)?;
            }
            let id = step
                .get("command")
                .or_else(|| step.get("id"))
                .and_then(Value::as_str)
                .ok_or_else(|| bad("engine.batch", "each step needs `command` (a command id)"))?;
            if NOT_IN_BATCH.contains(&id) || super::scripts::RUNS_SCRIPTS.contains(&id) {
                return Err(bad("engine.batch", format!("`{id}` can't run inside a batch")));
            }
            // Literal steps preserve imported text such as "$1.layer".
            let raw = step.get("params").cloned().unwrap_or_else(|| json!({}));
            let params = match step.get("literalParams") {
                Some(Value::Bool(true)) => raw,
                None | Some(Value::Bool(false)) => substitute(&raw, &[], results, s.services.as_ref(), &inserted)?,
                Some(Value::Array(names)) if names.iter().all(Value::is_string) => substitute(&raw, names, results, s.services.as_ref(), &inserted)?,
                _ => return Err(bad("engine.batch", "literalParams must be a boolean or a list of parameter names")),
            };
            let result = s.execute_checked(id, params)?;
            if s.tracking_cancelled() {
                return Err(EngineError::Cancelled);
            }
            Ok(result)
        };
        match run(s, &results) {
            Ok(r) => results.push(r),
            Err(e) => {
                let id = step.get("command").or_else(|| step.get("id")).and_then(Value::as_str).unwrap_or("?");
                let note = if atomic {
                    roll_back(s, project, history, state, event_mark);
                    "; the batch was rolled back (nothing changed)".to_string()
                } else {
                    fold(s, &project, &history, &label);
                    format!("; steps 1–{i} were applied")
                };
                return Err(if matches!(e, EngineError::Cancelled) {
                    EngineError::Cancelled
                } else {
                    EngineError::Other(format!("step {} ({id}): {e}{note}", i + 1))
                });
            }
        }
    }
    fold(s, &project, &history, &label);
    Ok(json!({"steps": results.len(), "results": results}))
}

pub(super) fn roll_back(s: &mut Session, project: Arc<l8engine_project::Project>, history: crate::History, state: crate::EditorState, event_mark: usize) {
    // The snapshot is the intermediate state the failing step left: comparing it with the
    // restored editor detects a restart or cross-comp switch inside the batch, so the pre-batch
    // token is never revived. Do not restore `ime_revision`: a transient text edit inside the
    // batch already advanced this process-monotonic high-water mark, and rewinding it would reuse
    // a stamp (letting a wide-selection composition look current). An unrelated failed batch did
    // not advance it, so its value stays exactly as it was.
    let edited = crate::commands::text_edit::active_editor_snapshot(s);
    let interim_revision = s.ime_revision;
    s.project = project;
    s.history = history;
    s.state = state;
    s.events.truncate(event_mark);
    s.sanitize_after_replacement(edited.as_ref());
    s.ime_revision = s.ime_revision.max(interim_revision);
    s.bump();
}

/// Fold the undo steps recorded since the project was `snap` into one step called `label`.
pub(super) fn fold(s: &mut Session, snap: &Arc<l8engine_project::Project>, before: &crate::History, label: &str) {
    if Arc::ptr_eq(&s.project, snap) || s.history.undo.is_empty() {
        return;
    }
    // Individual edits may already have evicted the batch's first snapshot and earlier undo
    // steps. Build the single entry from the saved history, then apply the user's limit once.
    let mut history = before.clone();
    history.record(label, snap.clone(), s.prefs.general.undo_levels.max(1) as usize);
    s.history = history;
}

pub fn specs() -> Vec<CommandSpec> {
    vec![CommandSpec {
        id: "engine.batch",
        label: "Run Commands (Batch)",
        menu: &[],
        shortcut: None,
        alt_shortcuts: &[],
        params: "{steps: [{command, params?, literalParams?: true or the names of parameters whose text stays as it is}], label? (undo step name, default Batch), atomic?: bool (default true: a failing step rolls the whole batch back)} → {steps, results: [each step's result]}; a string param \"$N\" or \"$N.key.0\" is step N's result (1-based), e.g. {\"layer\": \"$1.layer\"}",
        enabled: always,
        run: batch,
        // The steps journal themselves.
        journal: false,
    }]
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use crate::Session;

    #[test]
    fn long_batches_preserve_the_original_undo_boundary_and_prior_steps() {
        let mut s = Session::default();
        s.prefs.general.undo_levels = 4;
        s.execute("comp.new", json!({"width": 100, "height": 100})).unwrap();
        for _ in 0..2 {
            s.execute("layer.newNull", json!({})).unwrap();
        }
        let before = s.project.clone();
        let steps: Vec<_> = (0..20).map(|_| json!({"command": "layer.newNull"})).collect();
        s.execute_checked("engine.batch", json!({"label": "Long Batch", "steps": steps})).unwrap();
        assert_eq!(s.history.undo.len(), 4);
        assert_eq!(s.history.undo.last().unwrap().0, "Long Batch");
        assert!(s.undo());
        assert!(s.project.same_content(&before));
        assert!(s.redo());
        assert_eq!(s.active_comp().unwrap().layers.len(), 22);
        assert!(s.undo());
        assert!(s.undo());
        assert_eq!(s.active_comp().unwrap().layers.len(), 1);
    }

    #[test]
    fn partial_long_batches_fold_applied_edits_into_one_step() {
        let mut s = Session::default();
        s.prefs.general.undo_levels = 2;
        s.execute("comp.new", json!({"width": 100, "height": 100})).unwrap();
        let before = s.project.clone();
        let mut steps: Vec<_> = (0..10).map(|_| json!({"command": "layer.newNull"})).collect();
        steps.push(json!({"command": "no.suchCommand"}));
        assert!(s.execute_checked("engine.batch", json!({"atomic": false, "steps": steps})).is_err());
        assert_eq!(s.active_comp().unwrap().layers.len(), 10);
        assert!(s.undo());
        assert!(s.project.same_content(&before));
    }

    /// Failed atomic steps discard their UI events while preserving events queued beforehand.
    #[test]
    fn atomic_batch_event_rollback_preserves_prior_events() {
        for atomic in [true, false] {
            let mut s = Session::default();
            s.execute("comp.new", json!({"name": "First", "width": 100, "height": 100})).unwrap();
            let first = s.active_comp_id().unwrap();
            s.execute("comp.new", json!({"name": "Second", "width": 100, "height": 100})).unwrap();
            let second = s.active_comp_id().unwrap();
            s.drain_events();
            s.execute("comp.open", json!({"comp": first.0})).unwrap();
            let result = s.execute_checked(
                "engine.batch",
                json!({"atomic": atomic, "steps": [
                    {"command": "comp.open", "params": {"comp": second.0}},
                    {"command": "no.suchCommand", "params": {}}
                ]}),
            );
            assert!(result.is_err());
            assert_eq!(s.active_comp_id(), Some(if atomic { first } else { second }));
            let opened: Vec<_> =
                s.drain_events().into_iter().filter_map(|event| if let crate::Event::OpenComp(id) = event { Some(id) } else { None }).collect();
            assert_eq!(opened, if atomic { vec![first] } else { vec![first, second] });
        }
    }

    #[test]
    fn batch_refs_one_undo_step_and_rollback() {
        let mut s = Session::default();
        s.execute("comp.new", json!({"name": "B", "width": 100, "height": 100})).unwrap();
        let undo_before = s.history.undo.len();
        let r = s
            .execute_checked(
                "engine.batch",
                json!({"label": "Build", "steps": [
                    {"command": "layer.newSolid", "params": {"name": "Box", "color": "#ff0000"}},
                    {"command": "prop.set", "params": {"layer": "$1.layer", "path": "transform/opacity", "value": 40}},
                    {"command": "layer.rename", "params": {"layer": "$1.layer", "name": "Red Box"}},
                ]}),
            )
            .unwrap();
        assert_eq!(r["steps"], 3);
        let lid = r["results"][0]["layer"].as_u64().unwrap();
        let comp = s.active_comp().unwrap();
        let l = comp.layer(l8engine_project::LayerId(lid)).unwrap();
        assert_eq!(l.name, "Red Box");
        assert_eq!(l.props.prop("transform/opacity").unwrap().value.as_f64(), 40.0);
        assert_eq!(s.history.undo.len(), undo_before + 1, "one undo step");
        assert_eq!(s.history.undo.last().unwrap().0, "Build");
        assert!(s.undo());
        assert!(s.active_comp().unwrap().layers.is_empty());
        assert!(s.redo());

        // A failing step rolls back the earlier ones and names the step.
        let n = s.active_comp().unwrap().layers.len();
        let e = s
            .execute_checked(
                "engine.batch",
                json!({"steps": [
                    {"command": "layer.newNull", "params": {}},
                    {"command": "prop.set", "params": {"layer": "$1.layer", "path": "transform/nope", "value": 1}},
                ]}),
            )
            .unwrap_err()
            .to_string();
        assert!(e.starts_with("step 2 (prop.set)") && e.contains("rolled back"), "{e}");
        assert_eq!(s.active_comp().unwrap().layers.len(), n);
        // Bad references are reported.
        let e = s.execute_checked("engine.batch", json!({"steps": [{"command": "layer.rename", "params": {"layer": "$3.layer", "name": "x"}}]})).unwrap_err();
        assert!(e.to_string().contains("refers to step 3"), "{e}");
    }

    #[test]
    fn named_parameters_keep_their_text_beside_references() {
        let mut s = Session::default();
        s.execute("comp.new", json!({"width": 100, "height": 100})).unwrap();
        let steps = |literal: Value| {
            json!({"steps": [
                {"command": "layer.newText", "params": {"text": "a"}},
                {"command": "layer.setText", "params": {"layer": "$1.layer", "text": "$20"}, "literalParams": literal},
            ]})
        };
        assert!(s.execute_checked("engine.batch", steps(Value::Null)).is_err());
        assert!(s.execute_checked("engine.batch", steps(json!([1]))).is_err());
        s.execute_checked("engine.batch", steps(json!(["text"]))).unwrap();
        let shown = s.active_comp().unwrap().layers.iter().any(|layer| layer.props.prop("text/sourceText").and_then(|text| text.value.as_text()).is_some_and(|text| text.text == "$20"));
        assert!(shown);
    }

    #[test]
    fn references_cannot_multiply_a_large_result() {
        let mut s = Session::default();
        s.execute("comp.new", json!({"width": 100, "height": 100})).unwrap();
        let layers: Vec<_> = (0..900).map(|_| s.execute("layer.newNull", json!({})).unwrap()["layer"].clone()).collect();
        let steps = |count: usize| {
            let select = json!({"command": "layer.select", "params": {"layers": layers}});
            json!({"steps": [select, {"command": "layer.setComment", "params": {"layers": [layers[0]], "comment": vec!["$1"; count]}}]})
        };
        let refused = s.execute_checked("engine.batch", steps(20_000)).unwrap_err().to_string();
        assert!(refused.contains("insert too much"), "{refused}");
        let small = s.execute_checked("engine.batch", steps(10)).map_err(|error| error.to_string());
        assert!(small.as_ref().err().is_none_or(|error| !error.contains("insert too much")), "{small:?}");
    }

    #[test]
    fn a_guard_can_stop_a_batch_between_steps_that_change_nothing() {
        let mut s = Session::default();
        s.execute("comp.new", json!({"width": 100, "height": 100})).unwrap();
        s.execute("layer.newNull", json!({})).unwrap();
        let calls = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let seen = calls.clone();
        s.edit_guard = Some(std::sync::Arc::new(move |_, _| if seen.fetch_add(1, std::sync::atomic::Ordering::Relaxed) < 3 { Ok(()) } else { Err("enough".into()) }));
        let steps = vec![json!({"command": "edit.copy"}); 10];
        assert!(s.execute_checked("engine.batch", json!({"steps": steps})).unwrap_err().to_string().contains("enough"));
        assert_eq!(calls.load(std::sync::atomic::Ordering::Relaxed), 4);
    }
}
