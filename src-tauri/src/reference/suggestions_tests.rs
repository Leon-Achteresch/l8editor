use super::*;
use l8engine_automation::Backend;
use serde_json::{Value, json};

const EFFECTS: [Effect; 3] = [Effect::Builds, Effect::Clears, Effect::Transforms];
const DIRECTIONS: [Direction; 8] =
    [Direction::Left, Direction::Right, Direction::Up, Direction::Down, Direction::ZoomIn, Direction::ZoomOut, Direction::Spin, Direction::Local];

fn event(effect: Effect, direction: Direction) -> Event {
    Event { start: 0.0, end: 0.5, peak: 0.2, strength: 1.0, easing: Easing::Out, direction, effect, rebounds: false, pulses: 1 }
}

#[test]
fn every_suggested_preset_exists_with_its_direction() {
    let mut backend = Backend::headless(l8engine_host::session());
    let known = backend.exec("motion.presets", json!({})).unwrap();
    let suggested = EFFECTS.iter().flat_map(|effect| DIRECTIONS.map(|direction| preset(*effect, direction))).chain(["wander"]);
    for written in suggested.filter(|written| *written != MOVE) {
        let mut words = written.split(" direction ");
        let id = words.next().unwrap();
        let found = known.as_array().unwrap().iter().find(|preset| preset["id"] == id).unwrap_or_else(|| panic!("{id} fehlt"));
        if let Some(direction) = words.next() {
            assert!(found["directions"].as_array().is_some_and(|all| all.contains(&Value::from(direction))), "{written}: {found}");
        }
    }
}

#[test]
fn frequent_kinds_come_first_and_stay_few() {
    let mut events = vec![event(Effect::Clears, Direction::Local), event(Effect::Builds, Direction::ZoomIn), event(Effect::Builds, Direction::ZoomIn)];
    assert_eq!(presets(&events, false), ["popIn", "softOut"]);
    assert_eq!(presets(&events, true), ["wander", "popIn", "softOut"]);
    events.extend(DIRECTIONS.map(|direction| event(Effect::Transforms, direction)));
    assert_eq!(presets(&events, true).len(), MAX_SUGGESTIONS);
    assert!(presets(&[], false).is_empty());
}

#[test]
fn very_short_phases_are_switches_and_not_animations() {
    assert!(manner(Easing::Linear, 0.1).contains("layer.timing"));
    assert_eq!(manner(Easing::Linear, 0.3), "ease linear und duration etwa 0,20 s");
    assert!(manner(Easing::Out, 0.3).starts_with("ease snappy und duration etwa 0,75 s"));
    assert_eq!(manner(Easing::Linear, 0.0), "ease linear");
}
