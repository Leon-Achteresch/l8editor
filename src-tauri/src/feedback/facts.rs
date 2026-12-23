use super::{crash, system};
use crate::l8engine::Engine;
use l8engine_automation::Backend;
use l8engine_engine::Session;
use l8engine_engine::keyframe::Value;
use l8engine_engine::project::{Comp, ItemKind, Layer, Marker, PropGroup};
use serde::Serialize;
use std::path::Path;
use std::time::Duration;

const ENGINE_TIMEOUT: Duration = Duration::from_secs(3);
const MAX_WORDS: usize = 20_000;
const PHRASE_WORDS: usize = 6;
const MIN_PHRASE_WORDS: usize = 4;
const EFFECTS: &str = "effects";
const SOURCE_TEXT: &str = "text/sourceText";

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectFacts {
    pub width: u32,
    pub height: u32,
    pub frame_rate: f64,
    pub seconds: f64,
    pub layers: usize,
    pub comps: usize,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectReading {
    pub project: Option<ProjectFacts>,
    pub private_words: Vec<String>,
    #[serde(skip)]
    pub incomplete: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Facts {
    version: String,
    system: String,
    webview: Option<String>,
    user_name: Option<String>,
    crash: Option<String>,
    project_checked: bool,
    #[serde(flatten)]
    reading: ProjectReading,
}

pub fn read(backend: &mut Backend) -> ProjectReading {
    backend.session().map(|session| read_session(session)).unwrap_or_default()
}

fn read_session(session: &Session) -> ProjectReading {
    let comps: Vec<&Comp> = session.project.items.values().filter_map(|item| item.as_comp()).collect();
    let project = session.active_comp().map(|comp| ProjectFacts {
        width: comp.width,
        height: comp.height,
        frame_rate: comp.frame_rate.as_f64(),
        seconds: comp.duration.seconds(),
        layers: comp.layers.iter().count(),
        comps: comps.len(),
    });
    let mut words: Vec<String> = session.path.iter().filter_map(|path| stem(path)).collect();
    for item in session.project.items.values() {
        words.extend([item.name.clone(), item.comment.clone()]);
        if let ItemKind::Footage(footage) = &item.kind {
            words.extend(stem(&footage.path));
            words.extend(footage.layer.iter().map(|layer| layer.name.clone()));
        }
    }
    for comp in comps {
        words.extend(marker_words(&comp.markers));
        words.extend(comp.timeline_tracks.iter().map(|track| track.name.clone()));
        words.extend(comp.layers.iter().flat_map(layer_words));
        if let Some(template) = &comp.essential {
            words.push(template.name.clone());
            words.extend(template.controls.iter().map(|control| control.name.clone()));
        }
    }
    let private_words = distinct(&words);
    ProjectReading { project, incomplete: private_words.len() > MAX_WORDS, private_words }
}

fn stem(path: &str) -> Option<String> {
    Path::new(path).file_stem().map(|stem| stem.to_string_lossy().into_owned())
}

fn marker_words(markers: &[Marker]) -> Vec<String> {
    markers.iter().flat_map(|marker| [marker.comment.clone(), marker.chapter.clone(), marker.url.clone()]).collect()
}

fn layer_words(layer: &Layer) -> Vec<String> {
    let source = layer.props.prop(SOURCE_TEXT);
    let values = source.into_iter().flat_map(|property| std::iter::once(&property.value).chain(property.keys.iter().map(|key| &key.value)));
    let texts = values.filter_map(|value| match value {
        Value::Text(document) => Some(document.text.clone()),
        _ => None,
    });
    let mut words: Vec<String> = [layer.name.clone(), layer.comment.clone()].into_iter().chain(marker_words(&layer.markers)).chain(texts).collect();
    group_names(&layer.props, &mut words);
    words
}

fn group_names(group: &PropGroup, names: &mut Vec<String>) {
    for child in group.groups().filter(|child| child.match_id != EFFECTS) {
        names.push(child.name.clone());
        group_names(child, names);
    }
}

fn distinct(words: &[String]) -> Vec<String> {
    let lines = words.iter().flat_map(|word| word.split(['\n', '\r', '\u{3}'])).map(str::trim).filter(|line| !line.is_empty());
    let mut found: Vec<String> = lines.flat_map(phrases).collect();
    found.sort();
    found.dedup();
    found.truncate(MAX_WORDS + 1);
    found
}

fn phrases(line: &str) -> Vec<String> {
    let words: Vec<&str> = line.split_whitespace().collect();
    if words.len() < PHRASE_WORDS + MIN_PHRASE_WORDS {
        return vec![line.to_string()];
    }
    let mut parts: Vec<Vec<&str>> = words.chunks(PHRASE_WORDS).map(<[&str]>::to_vec).collect();
    if parts.last().is_some_and(|last| last.len() < MIN_PHRASE_WORDS)
        && let Some(rest) = parts.pop()
        && let Some(last) = parts.last_mut()
    {
        last.extend(rest);
    }
    parts.iter().map(|part| part.join(" ")).collect()
}

fn user_name() -> Option<String> {
    crate::mcp::config::home_dir().file_name().map(|name| name.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn feedback_facts(app: tauri::AppHandle, engine: tauri::State<'_, Engine>) -> Result<Facts, String> {
    let answer = engine.with(read);
    let version = app.package_info().version.to_string();
    let folder = crate::mcp::config::config_dir(&app.config().identifier);
    tokio::task::spawn_blocking(move || {
        let reading = answer.ok().and_then(|receiver| receiver.recv_timeout(ENGINE_TIMEOUT).ok());
        Facts {
            version,
            system: system::describe(),
            webview: tauri::webview_version().ok(),
            user_name: user_name(),
            crash: crash::recent(&folder),
            project_checked: reading.as_ref().is_some_and(|reading| !reading.incomplete),
            reading: reading.unwrap_or_default(),
        }
    })
    .await
    .map_err(|_| "Die technischen Angaben ließen sich nicht lesen.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn backend() -> Backend {
        Backend::headless(l8engine_host::session())
    }

    #[test]
    fn an_empty_project_has_no_facts_and_no_words() {
        assert_eq!(read(&mut backend()), ProjectReading::default());
    }

    #[test]
    fn a_project_reports_its_size_and_every_name_and_text_in_it() {
        let mut backend = backend();
        backend.exec("comp.new", json!({"name": "Hochzeit Meier", "width": 1080, "height": 1920, "frameRate": 29.97, "duration": 4})).unwrap();
        backend.exec("layer.newText", json!({"text": "Anna & Ben\nsagen Ja"})).unwrap();
        backend.exec("layer.newSolid", json!({"name": "Geheime Fläche"})).unwrap();
        let reading = read(&mut backend);
        let project = reading.project.unwrap();
        assert_eq!((project.width, project.height, project.layers, project.comps), (1080, 1920, 2, 1));
        assert!((project.frame_rate - 29.97).abs() < 0.01 && (project.seconds - 4.0).abs() < 0.05);
        for word in ["Hochzeit Meier", "Anna & Ben", "sagen Ja", "Geheime Fläche"] {
            assert!(reading.private_words.iter().any(|found| found == word), "{word}: {:?}", reading.private_words);
        }
    }

    #[test]
    fn mask_and_shape_names_count_but_effect_names_stay_readable() {
        let mut backend = backend();
        backend.exec("file.openDemoProject", json!({})).unwrap();
        let session = backend.session().unwrap();
        let comp = session.active_comp().unwrap();
        let mut names = Vec::new();
        for layer in comp.layers.iter() {
            group_names(&layer.props, &mut names);
            let effects = layer.effects().into_iter().flat_map(PropGroup::groups);
            assert!(effects.into_iter().all(|effect| !names.contains(&effect.name)));
        }
        assert!(!names.is_empty());
    }

    #[test]
    fn long_lines_become_phrases_and_nothing_appears_twice() {
        assert_eq!(distinct(&["a\nb".into(), " b ".into(), String::new()]), ["a", "b"]);
        assert_eq!(phrases("eins zwei drei vier fünf sechs sieben acht neun zehn"), ["eins zwei drei vier fünf sechs", "sieben acht neun zehn"]);
        assert_eq!(phrases("eins zwei drei vier fünf sechs sieben acht neun"), ["eins zwei drei vier fünf sechs sieben acht neun"]);
        assert_eq!(phrases(&"wort ".repeat(13)).len(), 2);
    }

    #[test]
    fn too_many_names_are_reported_instead_of_dropped() {
        let names: Vec<String> = (0..MAX_WORDS + 5).map(|index| format!("Name {index}")).collect();
        assert_eq!(distinct(&names).len(), MAX_WORDS + 1);
    }
}
