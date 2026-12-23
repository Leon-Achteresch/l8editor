use super::events::{Direction, Easing, Effect, Event, SMOOTHING_SECONDS};
use super::profile::seconds;
use std::collections::BTreeMap;

const MAX_SUGGESTIONS: usize = 4;
const SWITCH_SECONDS: f64 = 0.2;
const FAST_START_FACTOR: f64 = 2.5;
const MOVE: &str = "add_keyframe auf transform/position";

pub fn presets(events: &[Event], mostly_moving: bool) -> Vec<&'static str> {
    let mut counts: BTreeMap<(Effect, Direction), usize> = BTreeMap::new();
    for event in events {
        *counts.entry((event.effect, event.direction)).or_default() += 1;
    }
    let mut ranked: Vec<((Effect, Direction), usize)> = counts.into_iter().collect();
    ranked.sort_by_key(|(_, count)| std::cmp::Reverse(*count));
    let mut chosen: Vec<&'static str> = Vec::new();
    for name in mostly_moving.then_some("wander").into_iter().chain(ranked.into_iter().map(|((effect, direction), _)| preset(effect, direction))) {
        if !chosen.contains(&name) {
            chosen.push(name);
        }
    }
    chosen.truncate(MAX_SUGGESTIONS);
    chosen
}

fn preset(effect: Effect, direction: Direction) -> &'static str {
    match (effect, direction) {
        (Effect::Builds, Direction::Left) => "slideIn direction right",
        (Effect::Builds, Direction::Right) => "slideIn direction left",
        (Effect::Builds, Direction::Up) => "riseIn direction down",
        (Effect::Builds, Direction::Down) => "riseIn direction up",
        (Effect::Builds, Direction::ZoomIn) => "popIn",
        (Effect::Builds, Direction::ZoomOut) => "zoomIn",
        (Effect::Builds, Direction::Spin) => "spiralIn",
        (Effect::Builds, Direction::Local) => "wipeIn",
        (Effect::Clears, Direction::Left) => "slideOut direction left",
        (Effect::Clears, Direction::Right) => "slideOut direction right",
        (Effect::Clears, Direction::Up) => "slideOut direction up",
        (Effect::Clears, Direction::Down) => "slideOut direction down",
        (Effect::Clears, Direction::ZoomIn) => "zoomOut",
        (Effect::Clears, Direction::ZoomOut) => "popOut",
        (Effect::Clears, Direction::Spin) => "spinFlyOut",
        (Effect::Clears, Direction::Local) => "softOut",
        (Effect::Transforms, Direction::Left | Direction::Right | Direction::Up | Direction::Down) => MOVE,
        (Effect::Transforms, Direction::ZoomIn | Direction::ZoomOut) => "zoomPunch",
        (Effect::Transforms, Direction::Spin) => "spinOnce",
        (Effect::Transforms, Direction::Local) => "pulse",
    }
}

pub fn manner(easing: Easing, typical: f64) -> String {
    if (f64::EPSILON..SWITCH_SECONDS).contains(&typical) {
        return "meist harte Umschaltungen: Ebenen ohne Animation mit layer.timing erscheinen lassen".into();
    }
    let lasting = |factor: f64, added: f64| if typical > 0.0 { format!(" und duration etwa {}", seconds(typical * factor + added)) } else { String::new() };
    match easing {
        Easing::Out => format!("ease snappy{}, Beginn genau auf dem Schnitt oder am Anfang", lasting(FAST_START_FACTOR, 0.0)),
        Easing::In => "eigene Keyframes mit easyEaseOut".into(),
        Easing::InOut => "layerOffset oder eigene Keyframes mit easyEase".into(),
        Easing::Linear => format!("ease linear{}", lasting(1.0, -SMOOTHING_SECONDS)),
    }
}

#[cfg(test)]
#[path = "suggestions_tests.rs"]
mod tests;
