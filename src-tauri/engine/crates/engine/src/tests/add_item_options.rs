//! `layer.addItem {in, out, anchor}` (#2026): place a layer's In / Out points and Anchor Point in
//! the same call, so one command does what addItem + layer.timing + prop.set did.

use l8engine_project::{Footage, FootageKind, ItemKind, Layer, LayerId, LayerSource};
use l8engine_time::Tick;
use serde_json::{Value, json};

use crate::Session;

/// A 10 s, 30 fps comp with a 100 x 50 solid item; returns the session, the item id and the solid's first layer.
fn setup() -> (Session, u64, u64) {
    let mut s = Session::default();
    s.execute_checked("comp.new", json!({"width": 640, "height": 360, "frameRate": 30, "duration": 10})).unwrap();
    let l = s.execute_checked("layer.newSolid", json!({"name": "S", "color": "#fff", "width": 100, "height": 50})).unwrap()["layer"].as_u64().unwrap();
    let item = match &s.active_comp().unwrap().layer(LayerId(l)).unwrap().source {
        LayerSource::Solid { item } => item.0,
        other => panic!("not a solid: {other:?}"),
    };
    (s, item, l)
}

fn layer(s: &Session, id: u64) -> &Layer {
    s.active_comp().unwrap().layer(LayerId(id)).unwrap()
}

fn anchor(s: &Session, id: u64) -> [f64; 3] {
    layer(s, id).props.prop("transform/anchor").unwrap().value.as_vec3()
}

fn secs(t: Tick) -> f64 {
    t.seconds()
}

#[test]
fn in_out_and_anchor_in_one_call() {
    let (mut s, item, _) = setup();
    let id = s.execute_checked("layer.addItem", json!({"item": item, "time": 1.0, "in": 2.0, "out": 4.0, "anchor": [10.0, 20.0]})).unwrap()["layer"]
        .as_u64()
        .unwrap();
    let l = layer(&s, id);
    assert_eq!((secs(l.start_time), secs(l.in_point), secs(l.out_point)), (1.0, 2.0, 4.0));
    assert_eq!(anchor(&s, id)[..2], [10.0, 20.0]);
}

#[test]
fn only_in_or_only_out_keeps_the_other_default() {
    let (mut s, item, _) = setup();
    let a = s.execute_checked("layer.addItem", json!({"item": item, "in": 3.0})).unwrap()["layer"].as_u64().unwrap();
    assert_eq!((secs(layer(&s, a).in_point), secs(layer(&s, a).out_point)), (3.0, 10.0));
    let b = s.execute_checked("layer.addItem", json!({"item": item, "out": 5.0})).unwrap()["layer"].as_u64().unwrap();
    assert_eq!((secs(layer(&s, b).in_point), secs(layer(&s, b).out_point)), (0.0, 5.0));
}

#[test]
fn omitted_params_keep_the_default_placement() {
    let (mut s, item, first) = setup();
    let before = anchor(&s, first);
    let id = s.execute_checked("layer.addItem", json!({"item": item})).unwrap()["layer"].as_u64().unwrap();
    let l = layer(&s, id);
    assert_eq!((secs(l.in_point), secs(l.out_point)), (0.0, 10.0));
    assert_eq!(anchor(&s, id), before);
}

#[test]
fn invalid_values_are_errors_and_change_nothing() {
    let (mut s, item, _) = setup();
    let n = s.active_comp().unwrap().layers.len();
    let bad: [Value; 8] = [
        json!({"in": 5.0, "out": 5.0}),
        json!({"in": 6.0, "out": 2.0}),
        json!({"in": -1.0}),
        json!({"in": "soon"}),
        json!({"out": 1e300}),
        json!({"anchor": [1.0]}),
        json!({"anchor": [1.0, "x"]}),
        json!({"anchor": [1e300, 0.0]}),
    ];
    for extra in bad {
        let mut p = json!({"item": item});
        p.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
        assert!(s.execute("layer.addItem", p.clone()).is_err(), "{p}");
    }
    assert_eq!(s.active_comp().unwrap().layers.len(), n);
}

/// `in` applies before `out` (as `layer.timing`), so a range before the layer's start lands as asked.
#[test]
fn in_and_out_before_the_start_land_and_a_three_value_anchor_is_refused() {
    let (mut s, item, _) = setup();
    let id = s.execute_checked("layer.addItem", json!({"item": item, "time": 5.0, "in": 1.0, "out": 2.0})).unwrap()["layer"].as_u64().unwrap();
    assert_eq!((secs(layer(&s, id).in_point), secs(layer(&s, id).out_point)), (1.0, 2.0));
    assert!(s.execute_checked("layer.addItem", json!({"item": item, "anchor": [1.0, 2.0, 3.0]})).is_err());
}

fn picture(s: &mut Session, width: u32, height: u32, has_video: bool) -> u64 {
    let footage = Footage { kind: if has_video { FootageKind::Video } else { FootageKind::Audio }, width, height, has_video, duration: Tick::from_seconds_f64(2.0), ..Footage::default() };
    s.edit("Import", None, |project, _| Ok(project.add_item("Clip", l8engine_color::Label::Aqua, None, ItemKind::Footage(footage)).0)).unwrap()
}

fn scale(s: &Session, id: u64) -> [f64; 3] {
    layer(s, id).props.prop("transform/scale").unwrap().value.as_vec3()
}

#[test]
fn fit_scales_pictures_into_the_comp_and_puts_them_under_titles() {
    let (mut s, _, background) = setup();
    let title = s.execute_checked("layer.newText", json!({"text": "Titel"})).unwrap()["layer"].as_u64().unwrap();
    let sound = picture(&mut s, 0, 0, false);
    let music = s.execute_checked("layer.addItem", json!({"item": sound, "index": 1, "fit": true})).unwrap()["layer"].as_u64().unwrap();
    assert_eq!(scale(&s, music), [100.0; 3]);
    let add = |s: &mut Session, width, height, more: Value| {
        let item = picture(s, width, height, true);
        let mut params = json!({"item": item, "fit": true});
        params.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        s.execute_checked("layer.addItem", params).unwrap()["layer"].as_u64().unwrap()
    };
    let wide = add(&mut s, 1280, 360, json!({}));
    let tall = add(&mut s, 90, 180, json!({}));
    assert_eq!(scale(&s, wide), [50.0, 50.0, 100.0]);
    assert_eq!(scale(&s, tall), [200.0, 200.0, 100.0]);
    let order = |s: &Session| s.active_comp().unwrap().layers.iter().map(|l| l.id.0).collect::<Vec<_>>();
    assert_eq!(order(&s), [music, title, tall, wide, background]);
    let front = add(&mut s, 640, 360, json!({"index": 1}));
    assert_eq!(order(&s)[0], front);
    let under_logo = add(&mut s, 640, 360, json!({}));
    assert_eq!(order(&s), [front, music, title, under_logo, tall, wide, background]);
    let plain = picture(&mut s, 1280, 720, true);
    let plain = s.execute_checked("layer.addItem", json!({"item": plain})).unwrap()["layer"].as_u64().unwrap();
    assert_eq!(scale(&s, plain), [100.0; 3]);
}

#[test]
fn fit_puts_the_first_picture_under_the_only_title_and_over_a_shape() {
    let mut s = Session::default();
    s.execute_checked("comp.new", json!({"width": 640, "height": 360, "frameRate": 30, "duration": 10})).unwrap();
    let shape = s.execute_checked("layer.newShape", json!({"kind": "rect", "size": [640, 360]})).unwrap()["layer"].as_u64().unwrap();
    let title = s.execute_checked("layer.newText", json!({"text": "Titel"})).unwrap()["layer"].as_u64().unwrap();
    let item = picture(&mut s, 640, 360, true);
    let id = s.execute_checked("layer.addItem", json!({"item": item, "fit": true})).unwrap()["layer"].as_u64().unwrap();
    assert_eq!(s.active_comp().unwrap().layers.iter().map(|l| l.id.0).collect::<Vec<_>>(), [title, id, shape]);
}
