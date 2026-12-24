use l8engine_geom::vec2;
use l8engine_keyframe::{Ease, Interp};
use l8engine_project::LayerId;
use l8engine_render::EvalCtx;
use l8engine_time::Tick;
use serde_json::{Value, json};

use crate::Session;

const TIMES: [f64; 4] = [0.0, 0.4, 1.3, 2.0];

fn setup() -> (Session, u64) {
    let mut s = Session::default();
    s.execute_checked("comp.new", json!({"width": 640, "height": 360, "frameRate": 30, "duration": 4})).unwrap();
    let id = add(&mut s, "layer.newSolid", json!({"color": "#fff", "width": 100, "height": 50}));
    (s, id)
}

fn add(s: &mut Session, command: &str, params: Value) -> u64 {
    s.execute_checked(command, params).unwrap()["layer"].as_u64().unwrap()
}

fn places(s: &Session, id: u64, points: &[[f64; 2]]) -> Vec<[f64; 2]> {
    let (cid, comp) = (s.active_comp_id().unwrap(), s.active_comp().unwrap());
    let layer = comp.layer(LayerId(id)).unwrap();
    TIMES
        .iter()
        .flat_map(|time| {
            let matrix = EvalCtx::new(&s.project, cid, comp, Tick::from_seconds_f64(*time)).layer_to_comp(layer).0;
            points.iter().map(move |p| matrix.apply(vec2(p[0], p[1])))
        })
        .map(|p| [p.x, p.y])
        .collect()
}

#[track_caller]
fn same(a: &[[f64; 2]], b: &[[f64; 2]]) {
    for (a, b) in a.iter().zip(b) {
        assert!((a[0] - b[0]).abs() < 1e-6 && (a[1] - b[1]).abs() < 1e-6, "{a:?} is not {b:?}");
    }
}

#[test]
fn flipping_mirrors_the_picture_in_place_at_every_time() {
    let (mut s, id) = setup();
    s.execute_checked("prop.set", json!({"layer": id, "path": "transform/rotation", "value": 30})).unwrap();
    for (path, time, value) in [
        ("transform/scale", 0.0, json!([50, 80, 100])),
        ("transform/scale", 2.0, json!([150, 120, 100])),
        ("transform/anchor", 0.0, json!([10, 5, 0])),
        ("transform/anchor", 1.0, json!([80, 45, 0])),
        ("transform/anchor", 2.0, json!([20, 30, 0])),
    ] {
        s.execute_checked("prop.addKey", json!({"layer": id, "path": path, "time": time, "value": value})).unwrap();
    }
    let cid = s.active_comp_id().unwrap();
    s.edit("Ease", None, |project, _| {
        let layer = project.comp_mut(cid).unwrap().layer_mut(LayerId(id)).unwrap();
        for key in &mut layer.props.prop_mut("transform/scale").unwrap().keys {
            (key.in_interp, key.out_interp) = (Interp::Bezier, Interp::Bezier);
            key.in_ease = vec![Ease { speed: 20.0, influence: 0.6 }];
            key.out_ease = vec![Ease { speed: 90.0, influence: 0.4 }];
        }
        let key = &mut layer.props.prop_mut("transform/anchor").unwrap().keys[1];
        (key.spatial_in, key.spatial_out) = ([-15.0, 9.0, 0.0], [15.0, -9.0, 0.0]);
        Ok(())
    })
    .unwrap();
    let before = s.project.clone();
    let steps = s.history.undo.len();
    let plain = [[0.0, 0.0], [100.0, 0.0], [30.0, 50.0]];
    let wanted = places(&s, id, &plain);
    s.execute_checked("layer.transform", json!({"layers": [id], "op": "flipH"})).unwrap();
    same(&places(&s, id, &[[100.0, 0.0], [0.0, 0.0], [70.0, 50.0]]), &wanted);
    assert_eq!(s.history.undo.len(), steps + 1);
    s.execute_checked("layer.transform", json!({"layers": [id], "op": "flipV"})).unwrap();
    same(&places(&s, id, &[[100.0, 50.0], [0.0, 50.0], [70.0, 0.0]]), &wanted);
    assert!(s.undo() && s.undo());
    assert!(s.project.same_content(&before));
}

#[test]
fn flipping_several_layers_takes_text_3d_and_children_along() {
    let (mut s, solid) = setup();
    let deep = add(&mut s, "layer.newSolid", json!({"color": "#f00", "width": 60, "height": 60}));
    s.execute_checked("layer.setSwitch", json!({"layers": [deep], "switch": "threeD", "value": true})).unwrap();
    s.execute_checked("prop.set", json!({"layer": deep, "path": "transform/rotationY", "value": 40})).unwrap();
    let child = add(&mut s, "layer.newSolid", json!({"color": "#00f", "width": 20, "height": 20}));
    s.execute_checked("prop.set", json!({"layer": child, "path": "transform/position", "value": [380, 200, 0]})).unwrap();
    s.execute_checked("layer.setParent", json!({"layers": [child], "parent": solid})).unwrap();
    let title = add(&mut s, "layer.newText", json!({"text": "Titel"}));
    let bounds = |s: &Session| {
        let (cid, comp) = (s.active_comp_id().unwrap(), s.active_comp().unwrap());
        l8engine_render::content_bounds(&EvalCtx::new(&s.project, cid, comp, s.time()), comp.layer(LayerId(title)).unwrap()).unwrap()
    };
    let [left, top, right, _] = bounds(&s);
    let (old_solid, old_deep, old_child) = (places(&s, solid, &[[0.0, 0.0]]), places(&s, deep, &[[0.0, 0.0], [60.0, 60.0]]), places(&s, child, &[[0.0, 0.0]]));
    let old_title = places(&s, title, &[[left, top], [right, top]]);
    let steps = s.history.undo.len();
    s.execute_checked("layer.transform", json!({"layers": [solid, deep, child, title], "op": "flipH"})).unwrap();
    assert_eq!(s.history.undo.len(), steps + 1);
    same(&places(&s, solid, &[[100.0, 0.0]]), &old_solid);
    same(&places(&s, deep, &[[60.0, 0.0], [0.0, 60.0]]), &old_deep);
    same(&places(&s, title, &[[right, top], [left, top]]), &old_title);
    let mirrored: Vec<_> = old_child.iter().map(|p| [640.0 - p[0], p[1]]).collect();
    same(&places(&s, child, &[[0.0, 0.0]]), &mirrored);
}

#[test]
fn flipping_a_null_turns_around_its_anchor_and_a_camera_is_refused() {
    let (mut s, _) = setup();
    let empty = add(&mut s, "layer.newNull", json!({}));
    let anchor = |s: &Session| s.active_comp().unwrap().layer(LayerId(empty)).unwrap().props.prop("transform/anchor").unwrap().value.clone();
    let before = anchor(&s);
    s.execute_checked("layer.transform", json!({"layers": [empty], "op": "flipV"})).unwrap();
    assert_eq!(anchor(&s), before);
    let camera = add(&mut s, "layer.newCamera", json!({}));
    let steps = s.history.undo.len();
    assert!(s.execute("layer.transform", json!({"layers": [camera], "op": "flipH"})).is_err());
    assert_eq!(s.history.undo.len(), steps);
}

#[test]
fn an_unknown_operation_names_the_allowed_ones_and_changes_nothing() {
    let (mut s, id) = setup();
    let steps = s.history.undo.len();
    for op in ["mirror", "flip", ""] {
        let error = s.execute("layer.transform", json!({"layers": [id], "op": op})).unwrap_err().to_string();
        assert!(["reset", "center", "fitWidth", "flipH", "flipV"].iter().all(|known| error.contains(known)), "{error}");
    }
    assert_eq!(s.history.undo.len(), steps);
    for op in ["reset", "center", "fit", "fitWidth", "fitHeight", "flipH", "flipV"] {
        s.execute("layer.transform", json!({"layers": [id], "op": op})).unwrap();
    }
}
