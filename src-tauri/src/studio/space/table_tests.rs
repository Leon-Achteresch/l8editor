use super::super::things::corners;
use super::*;

fn thing(key: u64, kind: Kind, bounds: Bounds) -> Thing {
    Thing {
        key: Key::Layer(vec![key]),
        kind,
        name: String::new(),
        text: (kind == Kind::Text).then(|| format!("Text {key}")),
        layer: Some(key),
        comp: None,
        outline: corners(bounds),
        bounds,
        outside: 0.0,
        covered: 0.0,
        covered_by: None,
        opacity: 1.0,
        fills: false,
        space: None,
    }
}

fn moment(time: f64, things: Vec<Thing>) -> Moment {
    Moment { time, still: false, things, shots: Vec::new(), invisible: Vec::new(), unmeasured: 0 }
}

#[test]
fn the_same_object_keeps_its_number_and_tells_its_way() {
    let first = moment(0.0, vec![thing(5, Kind::Text, [0.0, 0.0, 100.0, 50.0]), thing(7, Kind::Shape, [500.0, 500.0, 600.0, 600.0])]);
    let second = moment(2.0, vec![thing(9, Kind::Shape, [0.0, 0.0, 10.0, 10.0]), thing(5, Kind::Text, [300.0, 0.0, 400.0, 50.0])]);
    let moments = [first, second];
    let (rows, _) = rows(&moments);
    assert_eq!(rows.iter().map(|row| row.seen[0].1.layer.unwrap()).collect::<Vec<_>>(), [9, 5, 7]);
    let head = Head { title: "Film".into(), size: [1000.0, 1000.0], notes: Vec::new() };
    let told = told(&head, &moments, &[Room { places: vec![0], areas: Vec::new() }]);
    assert!(told.contains("2 Ebene 5 Text „Text 5“: x 0–100 (0–10 %), y 0–50 (0–5 %) | 2 s: x 300–400"), "{told}");
    assert!(told.contains("wandert nach rechts, 150 px/s") && told.contains("nur bei 0 s"), "{told}");
}

#[test]
fn a_crowded_picture_keeps_the_important_lines() {
    let mut things: Vec<Thing> = (0..90).map(|index| thing(index, Kind::Shape, [0.0, 0.0, 8.0, 8.0])).collect();
    things.push(thing(99, Kind::Text, [100.0, 100.0, 500.0, 200.0]));
    let moments = [moment(1.0, things)];
    let head = Head { title: "Film".into(), size: [1000.0, 1000.0], notes: Vec::new() };
    let told = told(&head, &moments, &[Room { places: vec![0], areas: Vec::new() }]);
    assert!(told.lines().count() <= 40 && told.contains("Ebene 99 Text") && told.contains("Dazu 57 kleinere"), "{told}");
}

#[test]
fn wanted_cuts_are_not_reported() {
    let size = [1000.0, 1000.0];
    let cut = |bounds: Bounds, kind: Kind| cut_off(&Thing { outside: 0.3, ..thing(1, kind, bounds) }, size);
    assert_eq!(cut([-100.0, 200.0, 1100.0, 800.0], Kind::Video), None);
    assert_eq!(cut([800.0, 200.0, 1150.0, 300.0], Kind::Text).as_deref(), Some("rechts 150 px"));
    assert_eq!(cut([-100.0, 200.0, 1100.0, 300.0], Kind::Text).as_deref(), Some("links 100 px, rechts 100 px"));
}
