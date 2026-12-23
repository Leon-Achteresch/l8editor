use super::*;

fn measures() -> Measures {
    Measures {
        size: (1920, 1080),
        seconds: 20.0,
        still: false,
        per_second: 0.5,
        typical: 0.5,
        moving: 0.5,
        shot: Some(4.0),
        easings: vec![Easing::Linear, Easing::Out],
        brightness: 0.5,
        saturation: 0.2,
        ground: 0.5,
    }
}

fn failed(wanted: &Measures, found: &Measures) -> Vec<&'static str> {
    wanted.compare(found).iter().filter(|check| !check.passed).map(|check| check.name).collect()
}

#[test]
fn the_reference_passes_against_itself_in_any_size_of_the_same_shape() {
    let smaller = Measures { size: (1280, 720), seconds: 10.0, ..measures() };
    assert_eq!(measures().compare(&smaller).len(), 9);
    assert!(failed(&measures(), &smaller).is_empty());
}

#[test]
fn every_value_has_its_own_limit() {
    let cases: [(&str, Measures); 9] = [
        ("Format", Measures { seconds: 20.2, ..measures() }),
        ("Phasen je Sekunde", Measures { per_second: 0.71, ..measures() }),
        ("Typische Dauer", Measures { typical: 0.29, ..measures() }),
        ("Bewegte Zeit", Measures { moving: 0.24, ..measures() }),
        ("Schnitt", Measures { shot: None, ..measures() }),
        ("Beschleunigung", Measures { easings: vec![Easing::Out, Easing::In, Easing::Linear], ..measures() }),
        ("Helligkeit", Measures { brightness: 0.61, ..measures() }),
        ("Sättigung", Measures { saturation: 0.05, ..measures() }),
        ("Grundfläche", Measures { ground: 0.76, ..measures() }),
    ];
    for (name, found) in cases {
        assert_eq!(failed(&measures(), &found), [name]);
    }
    assert!(failed(&measures(), &Measures { per_second: 0.69, typical: 0.31, moving: 0.26, shot: Some(5.5), ground: 0.74, ..measures() }).is_empty());
}

#[test]
fn the_advice_follows_the_side_of_the_deviation() {
    let advice = |found: Measures| measures().compare(&found).into_iter().find(|check| !check.passed).unwrap().advice;
    assert!(advice(Measures { per_second: 2.0, ..measures() }).contains("überlappen"));
    assert!(advice(Measures { per_second: 0.1, ..measures() }).contains("trennen"));
    assert!(advice(Measures { shot: None, ..measures() }).contains("alle 4,00 s"));
    assert!(advice(Measures { size: (1080, 1920), ..measures() }).contains("Seitenverhältnis"));
}

#[test]
fn missing_short_phases_are_named_and_not_read_as_zero_seconds() {
    let flowing = Measures { typical: 0.0, ..measures() };
    let duration = |wanted: Measures, found: Measures| wanted.compare(&found).into_iter().find(|check| check.name == "Typische Dauer").unwrap();
    let merged = duration(measures(), flowing.clone());
    assert!(!merged.passed && merged.found == "keine kurzen Phasen" && merged.advice.contains("teilen"), "{}", merged.advice);
    let chopped = duration(flowing.clone(), measures());
    assert!(!chopped.passed && chopped.wanted == "keine kurzen Phasen" && chopped.advice.contains("ohne Pause"), "{}", chopped.advice);
    assert!(duration(flowing.clone(), flowing.clone()).passed);
    let calm = duration(Measures { per_second: 0.0, ..flowing.clone() }, measures());
    assert!(calm.advice.contains("streichen"), "{}", calm.advice);
    let still = duration(measures(), Measures { per_second: 0.0, ..flowing });
    assert!(still.advice.contains("steht alles still"), "{}", still.advice);
}

#[test]
fn a_still_image_only_sets_format_and_colors() {
    let still = Measures { still: true, seconds: 0.1, per_second: 0.0, typical: 0.0, moving: 0.0, shot: None, easings: vec![], ..measures() };
    let checks = still.compare(&measures());
    assert_eq!(checks.len(), 4);
    assert!(checks.iter().all(|check| check.passed));
}
