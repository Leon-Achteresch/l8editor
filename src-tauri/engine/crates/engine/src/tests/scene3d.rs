use l8engine_keyframe::Value as KV;
use l8engine_project::{Layer, LayerId, LayerSource, Renderer};
use l8engine_render::{EvalCtx, RenderOpts, Renderer as Painter};
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::model3d::{fixture, session as model_session};
use crate::Session;

const TEMPLATES: [&str; 4] = ["title", "product", "logo", "flythrough"];

fn session(w: u32, h: u32) -> Session {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name": "3D", "width": w, "height": h, "duration": 4.0, "frameRate": 30})).unwrap();
    s
}

fn layer(s: &Session, id: &Value) -> Layer {
    s.active_comp().unwrap().layer(LayerId(id.as_u64().unwrap())).unwrap().clone()
}

fn number(l: &Layer, path: &str) -> f64 {
    l.props.prop(path).unwrap_or_else(|| panic!("no {path}")).value.as_f64()
}

fn picture(s: &Session, seconds: f64) -> l8engine_render::Image {
    let r = Painter::new(&s.project, s.footage.as_ref(), RenderOpts { scale: 0.25, ..Default::default() });
    r.comp_frame(s.active_comp_id().unwrap(), Tick::from_seconds_f64(seconds))
}

fn spread(img: &l8engine_render::Image) -> f32 {
    let bright = |p: &[f32; 4]| p[0] + p[1] + p[2];
    let (low, high) = img.data.iter().map(bright).fold((f32::MAX, f32::MIN), |(a, b), v| (a.min(v), b.max(v)));
    high - low
}

#[test]
fn every_template_draws_moves_and_undoes_in_one_step() {
    for (w, h) in [(1920, 1080), (1080, 1920)] {
        for name in TEMPLATES {
            let mut s = session(w, h);
            let (before, steps) = (s.project.clone(), s.history.undo.len());
            let made = s.execute("scene3d.template", json!({"template": name})).unwrap_or_else(|e| panic!("{name}: {e}"));
            assert_eq!(s.history.undo.len(), steps + 1, "{name}");
            assert_eq!(s.active_comp().unwrap().renderer, Renderer::Advanced3D, "{name}");
            assert_eq!(json!(s.state.selected_layers.iter().map(|l| l.0).collect::<Vec<_>>()), json!([made["layer"]]), "{name}");
            let (early, late) = (picture(&s, 0.5), picture(&s, 3.0));
            assert!(spread(&late) > 0.6, "{name} {w}x{h}: flat picture ({})", spread(&late));
            assert!(early.data != late.data, "{name} stands still");
            assert!(early.data == picture(&s, 0.5).data, "{name} is not repeatable");
            s.execute("edit.undo", json!({})).unwrap();
            assert_eq!(s.project.items, before.items, "{name}");
        }
    }
}

#[test]
fn templates_refuse_bad_input_without_a_trace() {
    let mut s = session(640, 360);
    let before = s.project.clone();
    for p in [
        json!({"template": "nope"}),
        json!({}),
        json!({"template": "title", "material": "wood"}),
        json!({"template": "title", "lighting": "moon"}),
        json!({"template": "title", "start": -1}),
        json!({"template": "title", "duration": 0}),
        json!({"template": "title", "text": "\u{200b}"}),
        json!({"template": "product", "path": "missing.glb"}),
        json!({"template": "logo", "layer": 99}),
    ] {
        assert!(s.execute("scene3d.template", p.clone()).is_err(), "{p}");
        assert_eq!(s.project.items, before.items, "{p}");
    }
}

#[test]
fn long_and_umlaut_titles_fit_the_frame() {
    for text in ["ÄÖÜß éñ", "Ein ziemlich langer Titel mit vielen Wörtern darin", "Zeile eins\nZeile zwei"] {
        let mut s = session(1080, 1920);
        let made = s.execute("scene3d.template", json!({"template": "title", "text": text})).unwrap();
        let l = layer(&s, &made["layer"]);
        let ctx = EvalCtx::new(&s.project, s.active_comp_id().unwrap(), s.active_comp().unwrap(), Tick::ZERO);
        let b = l8engine_render::content_bounds(&ctx, &l).unwrap();
        assert!(b[2] - b[0] <= 1080.0 * 0.78 && b[3] - b[1] <= 1920.0 * 0.52, "{text}: {b:?}");
    }
}

#[test]
fn make3d_keeps_the_front_in_place_and_lights_once() {
    let mut s = session(1920, 1080);
    let t = s.execute("layer.newText", json!({"text": "Hallo", "position": [500, 400]})).unwrap()["layer"].clone();
    s.execute("scene3d.make3d", json!({"layers": [t], "depth": 60, "bevel": "angular", "bevelDepth": 5, "material": "metal"})).unwrap();
    let l = layer(&s, &t);
    assert!(l.is_3d());
    assert_eq!((number(&l, "geometryOptions/extrusionDepth"), number(&l, "geometryOptions/bevelDepth")), (60.0, 5.0));
    assert_eq!(number(&l, "materialOptions/metallic"), 100.0);
    let vector = |path: &str| l.props.prop(path).unwrap().value.as_vec3();
    let (anchor, position) = (vector("transform/anchor"), vector("transform/position"));
    assert_eq!([position[0] - anchor[0], position[1] - anchor[1], position[2] - anchor[2]], [500.0, 400.0, 0.0]);
    let lights = |s: &Session| s.active_comp().unwrap().layers.iter().filter(|l| l.is_light()).count();
    let first = lights(&s);
    assert!(first > 0);
    s.execute("scene3d.make3d", json!({"layers": [t], "depth": 90})).unwrap();
    assert_eq!(lights(&s), first);
    assert_eq!(number(&layer(&s, &t), "geometryOptions/extrusionDepth"), 90.0);
    assert_eq!(number(&layer(&s, &t), "geometryOptions/bevelDepth"), 5.0);
    for p in [json!({"layers": [t], "depth": -1}), json!({"layers": [t], "bevel": "round"}), json!({"layers": []})] {
        assert!(s.execute("scene3d.make3d", p.clone()).is_err(), "{p}");
    }
    let cam = s.execute("layer.newCamera", json!({})).unwrap()["layer"].clone();
    assert!(s.execute("scene3d.make3d", json!({"layers": [cam]})).is_err());
}

#[test]
fn lighting_presets_replace_each_other_and_keep_own_lights() {
    let mut s = session(1920, 1080);
    let own = s.execute("layer.newLight", json!({"kind": "Point", "name": "Meins"})).unwrap()["layer"].clone();
    let names = |s: &Session| s.active_comp().unwrap().layers.iter().filter(|l| l.is_light()).map(|l| l.name.clone()).collect::<Vec<_>>();
    for (preset, count) in [("studio", 3), ("neon", 4), ("spotlight", 3), ("sunset", 3), ("daylight", 3), ("none", 1)] {
        s.execute("scene3d.lighting", json!({"preset": preset})).unwrap();
        assert_eq!(names(&s).len(), count, "{preset}: {:?}", names(&s));
        layer(&s, &own);
    }
    assert!(s.execute("scene3d.lighting", json!({"preset": "moon"})).is_err());
    assert!(s.execute("scene3d.lighting", json!({"preset": "studio", "intensity": -5})).is_err());
}

#[test]
fn materials_apply_recolour_and_return_to_the_original() {
    let mut s = model_session();
    let made = s.execute("scene3d.model", json!({"path": fixture("quad.glb")})).unwrap();
    assert_eq!(made["missingTextures"], json!([]));
    let id = made["layer"].clone();
    let fresh = layer(&s, &id).props.sub("materialOptions").unwrap().clone();
    s.execute("material.preset", json!({"layers": [id], "preset": "glass", "color": "#ff0000"})).unwrap();
    let l = layer(&s, &id);
    assert!(number(&l, "materialOptions/glass") > 50.0);
    assert_eq!(l.props.prop("materialOptions/baseColor").unwrap().value, KV::Color([1.0, 0.0, 0.0, 1.0]));
    s.execute("material.preset", json!({"layers": [id], "preset": "original"})).unwrap();
    let ids = |g: &l8engine_project::PropGroup| g.children.iter().map(|c| c.match_id().to_string()).collect::<Vec<_>>();
    assert_eq!(ids(layer(&s, &id).props.sub("materialOptions").unwrap()), ids(&fresh));

    let cube = s.execute("layer.new3dPrimitive", json!({"kind": "cube"})).unwrap()["layer"].clone();
    assert!(s.execute("material.preset", json!({"layers": [cube], "preset": "original"})).is_err());
    assert!(s.execute("material.preset", json!({"layers": [cube], "preset": "metal", "color": "red-ish"})).is_err());
    let flat = s.execute("layer.newText", json!({"text": "Flach"})).unwrap()["layer"].clone();
    s.execute("material.preset", json!({"layers": [flat], "preset": "plastic", "color": [0.0, 1.0, 0.0]})).unwrap();
    let l = layer(&s, &flat);
    assert!(l.is_3d() && number(&l, "geometryOptions/extrusionDepth") > 0.0);
    let KV::Text(doc) = &l.props.prop("text/sourceText").unwrap().value else { panic!("no text") };
    assert_eq!(doc.fill[..3], [0.0, 1.0, 0.0]);
    let solid = s.execute("layer.newSolid", json!({})).unwrap()["layer"].clone();
    assert!(s.execute("material.preset", json!({"layers": [solid], "preset": "metal"})).is_err());
}

#[test]
fn models_are_centred_and_carry_their_product_template() {
    let mut s = model_session();
    let made = s.execute("scene3d.template", json!({"template": "product", "path": fixture("quad.glb")})).unwrap();
    let l = layer(&s, &made["layer"]);
    assert!(matches!(l.source, LayerSource::Model { .. }));
    let turn = l.props.prop("transform/rotationY").unwrap();
    assert_eq!(turn.keys.len(), 2);
    assert_eq!(turn.keys[1].value.as_f64() - turn.keys[0].value.as_f64(), 360.0);
    let LayerSource::Model { item } = l.source else { panic!() };
    let l8engine_project::ItemKind::Footage(f) = &s.project.item(item).unwrap().kind else { panic!() };
    let (low, high) = s.footage.model(item, f).unwrap().bounds().unwrap();
    let anchor = l.props.prop("transform/anchor").unwrap().value.as_vec3();
    let unit = number(&l, "geometryOptions/unitScale");
    assert!((anchor[0] - (low[0] + high[0]) / 2.0 * unit).abs() < 1e-6 && (anchor[1] + (low[1] + high[1]) / 2.0 * unit).abs() < 1e-6);
}

#[test]
fn camera_moves_start_where_the_camera_is_and_repeat_cleanly() {
    let mut s = session(1920, 1080);
    s.execute("layer.new3dPrimitive", json!({"kind": "cube"})).unwrap();
    let at = |s: &Session, cam: &Value, t: f64| {
        let ctx = EvalCtx::new(&s.project, s.active_comp_id().unwrap(), s.active_comp().unwrap(), Tick::from_seconds_f64(t));
        l8engine_render::three_d::camera::layer_camera(&ctx, &layer(s, cam)).eye
    };
    let cam = s.execute("scene3d.cameraMove", json!({"move": "orbit", "amount": 120, "duration": 2})).unwrap()["camera"].clone();
    let pivot = l8engine_geom::vec3(960.0, 540.0, 0.0);
    let reach = (at(&s, &cam, 0.0) - pivot).length();
    for i in 0..=20 {
        let d = (at(&s, &cam, i as f64 * 0.1) - pivot).length();
        assert!((d - reach).abs() / reach < 0.005, "{d} != {reach} at {i}");
    }
    let keys = |s: &Session| layer(s, &cam).props.prop("transform/position").unwrap().keys.len();
    let count = keys(&s);
    let (first, last) = (at(&s, &cam, 0.0), at(&s, &cam, 2.0));
    s.execute("scene3d.cameraMove", json!({"move": "orbit", "amount": 120, "duration": 2})).unwrap();
    assert_eq!(keys(&s), count);
    assert!((at(&s, &cam, 0.0) - first).length() < 1e-6 && (at(&s, &cam, 2.0) - last).length() < 1e-6);
    assert_eq!(s.active_comp().unwrap().layers.iter().filter(|l| l.is_camera()).count(), 1);
    for bad in [json!({"move": "spin"}), json!({"move": "orbit", "amount": 1e9}), json!({"move": "truck", "duration": -1})] {
        assert!(s.execute("scene3d.cameraMove", bad.clone()).is_err(), "{bad}");
    }

    let mut s = session(1920, 1080);
    let cam = s.execute("layer.newCamera", json!({})).unwrap()["layer"].clone();
    let framing = at(&s, &cam, 0.0);
    let aim = |s: &Session, t: f64| layer(s, &cam).props.prop("transform/poi").unwrap().value_at(Tick::from_seconds_f64(t)).as_vec3();
    let target = aim(&s, 0.0);
    for name in ["truck", "orbit", "dollyIn", "dollyOut", "crane"] {
        s.execute("scene3d.cameraMove", json!({"move": name, "start": 0, "duration": 3})).unwrap();
        assert!((at(&s, &cam, 0.0) - framing).length() < 0.5, "{name}");
        assert!((at(&s, &cam, 3.5) - framing).length() > 100.0, "{name}");
        assert_eq!(aim(&s, 3.5) == target, name != "truck", "{name}");
    }
}

#[test]
fn a_camera_move_below_one_frame_lasts_a_frame_and_leaves_the_time_before_it_alone() {
    const FRAME: f64 = 1.0 / 30.0;
    let eye = |s: &Session, cam: &Value, t: f64| {
        let ctx = EvalCtx::new(&s.project, s.active_comp_id().unwrap(), s.active_comp().unwrap(), Tick::from_seconds_f64(t));
        l8engine_render::three_d::camera::layer_camera(&ctx, &layer(s, cam)).eye
    };
    for name in ["truck", "orbit", "dollyIn", "dollyOut", "crane"] {
        for duration in [0.001, FRAME * 0.49] {
            let mut s = session(1920, 1080);
            let cam = s.execute("layer.newCamera", json!({})).unwrap()["layer"].clone();
            let framing = eye(&s, &cam, 0.0);
            let made = s.execute("scene3d.cameraMove", json!({"move": name, "start": 1, "duration": duration})).unwrap();
            assert_eq!(made["camera"], cam);
            for t in [0.0, 0.5, 1.0] {
                assert!((eye(&s, &cam, t) - framing).length() < 0.5, "{name} for {duration} s moved the camera at {t} s");
            }
            assert!((eye(&s, &cam, 1.0 + FRAME) - framing).length() > 100.0, "{name}");
            assert!((made["end"].as_f64().unwrap() - 1.0 - FRAME).abs() < 1e-6, "{made}");
        }
    }
}

#[test]
fn a_move_with_no_frame_left_is_refused_without_a_trace() {
    let mut s = session(640, 360);
    s.execute("layer.newCamera", json!({})).unwrap();
    let (before, steps) = (s.project.clone(), s.history.undo.len());
    for start in [119.0 / 30.0, 4.0, 100.0] {
        for duration in [json!(null), json!(0.001), json!(2)] {
            let error = s.execute("scene3d.cameraMove", json!({"move": "truck", "start": start, "duration": duration})).unwrap_err();
            assert!(error.to_string().contains("start"), "{error}");
            assert!(s.execute("scene3d.template", json!({"template": "title", "start": start, "duration": duration})).is_err());
        }
    }
    assert_eq!(s.project.items, before.items);
    assert_eq!(s.history.undo.len(), steps);

    let mut s = Session::default();
    s.execute("comp.new", json!({"name": "Slow", "width": 640, "height": 360, "duration": 10, "frameRate": 1})).unwrap();
    s.execute("time.set", json!({"time": 9})).unwrap();
    let made = s.execute("scene3d.cameraMove", json!({"move": "orbit"})).unwrap();
    assert_eq!((made["start"].as_f64(), made["end"].as_f64()), (Some(0.0), Some(9.0)));
    let mut s = Session::default();
    s.execute("comp.new", json!({"name": "Uneven", "width": 640, "height": 360, "duration": 25.0 / 11.0, "frameRate": 11})).unwrap();
    assert!(s.execute("scene3d.cameraMove", json!({"move": "orbit", "start": 24.0 / 11.0})).is_err());

    for fps in [11.0, 30.0] {
        let mut s = Session::default();
        s.execute("comp.new", json!({"name": "Still", "width": 640, "height": 360, "duration": 1.0 / fps, "frameRate": fps})).unwrap();
        s.execute("scene3d.template", json!({"template": "title"})).unwrap();
        let before = s.project.clone();
        assert!(s.execute("scene3d.cameraMove", json!({"move": "truck"})).is_err(), "{fps}");
        assert_eq!(s.project.items, before.items, "{fps}");
    }
}

#[test]
fn scenes_leave_an_animated_camera_and_other_animations_alone() {
    let mut s = session(1920, 1080);
    let cam = s.execute("layer.newCamera", json!({"type": "oneNode"})).unwrap()["layer"].clone();
    for (time, x) in [(0.0, 0.0), (1.0, 900.0)] {
        s.execute("prop.addKey", json!({"layer": cam, "path": "transform/position", "time": time, "value": [x, 540, -1800]})).unwrap();
    }
    let own = layer(&s, &cam);
    for template in TEMPLATES {
        s.execute("scene3d.template", json!({"template": template, "start": 2})).unwrap();
        let title = s.active_comp().unwrap().active_camera(Tick::from_seconds_f64(3.0)).unwrap();
        assert!(l8engine_render::three_d::camera::is_two_node(title), "{template}");
    }
    assert_eq!(layer(&s, &cam).props, own.props);
    let comp = s.active_comp().unwrap();
    assert_eq!(comp.active_camera(Tick::from_seconds_f64(1.0)).unwrap().id.0, cam.as_u64().unwrap());
    assert_ne!(comp.active_camera(Tick::from_seconds_f64(3.0)).unwrap().id.0, cam.as_u64().unwrap());

    let mut s = session(1920, 1080);
    s.execute("scene3d.template", json!({"template": "title", "start": 0})).unwrap();
    s.execute("scene3d.template", json!({"template": "flythrough", "start": 2})).unwrap();
    let later: Vec<&str> = s.active_comp().unwrap().layers.iter().filter(|l| l.in_point > Tick::ZERO).map(|l| l.name.as_str()).collect();
    assert_eq!(later.len(), 6, "{later:?}");
    assert!(s.active_comp().unwrap().active_camera(Tick::from_seconds_f64(1.0)).is_none());

    let mut s = session(1920, 1080);
    let t = s.execute("layer.newText", json!({"text": "Tief"})).unwrap()["layer"].clone();
    s.execute("scene3d.make3d", json!({"layers": [t]})).unwrap();
    for (time, depth) in [(0.0, 0.0), (1.0, 80.0)] {
        s.execute("prop.addKey", json!({"layer": t, "path": "geometryOptions/extrusionDepth", "time": time, "value": depth})).unwrap();
    }
    s.execute("time.set", json!({"time": 0})).unwrap();
    s.execute("material.preset", json!({"layers": [t], "preset": "metal"})).unwrap();
    assert_eq!(layer(&s, &t).props.prop("geometryOptions/extrusionDepth").unwrap().keys.len(), 2);
}

#[test]
fn a_backdrop_goes_behind_everything_and_the_sample_product_ignores_a_selected_cube() {
    let mut s = session(1920, 1080);
    let cube = s.execute("layer.new3dPrimitive", json!({"kind": "cube"})).unwrap()["layer"].clone();
    let made = s.execute("scene3d.template", json!({"template": "product", "background": true})).unwrap();
    assert_ne!(made["layer"], cube);
    assert!(layer(&s, &cube).props.prop("transform/rotationY").unwrap().keys.is_empty());
    assert_eq!(s.active_comp().unwrap().layers.last().unwrap().name, "Hintergrund");
}

#[test]
fn focus_blurs_what_is_away_from_the_target() {
    let mut s = session(1920, 1080);
    let near = s.execute("layer.new3dPrimitive", json!({"kind": "cube", "position": [600, 540, 0]})).unwrap()["layer"].clone();
    s.execute("layer.new3dPrimitive", json!({"kind": "cube", "position": [1500, 540, 1500]})).unwrap();
    s.execute("scene3d.lighting", json!({"preset": "studio"})).unwrap();
    let sharp = picture(&s, 0.0);
    let cam = s.execute("scene3d.focus", json!({"layer": near, "blur": 80})).unwrap()["camera"].clone();
    let soft = picture(&s, 0.0);
    let change = |x: std::ops::Range<usize>| {
        let w = sharp.width as usize;
        sharp.data.iter().zip(&soft.data).enumerate().filter(|(i, _)| x.contains(&(i % w))).map(|(_, (a, b))| (a[0] - b[0]).abs()).fold(0.0f32, f32::max)
    };
    let half = sharp.width as usize / 2;
    assert!(change(half..half * 2) > 0.05 && change(0..half) < change(half..half * 2), "{} {}", change(0..half), change(half..half * 2));
    let mut plain = session(1920, 1080);
    assert_eq!(plain.execute("scene3d.focus", json!({"blur": 0})).unwrap()["camera"], Value::Null);
    assert!(plain.active_comp().unwrap().layers.is_empty());
    s.execute("scene3d.focus", json!({"blur": 0})).unwrap();
    assert_eq!(layer(&s, &cam).props.prop("cameraOptions/dof").unwrap().value, KV::Bool(false));
    assert!(picture(&s, 0.0).data == sharp.data);
    assert!(s.execute("scene3d.focus", json!({"layer": cam})).is_err() && s.execute("scene3d.focus", json!({"blur": 101})).is_err());
}

fn distance(a: &[l8engine_render::Image], b: &[l8engine_render::Image]) -> Vec<f32> {
    let gap = |a: &l8engine_render::Image, b: &l8engine_render::Image| a.data.iter().flatten().zip(b.data.iter().flatten()).map(|(x, y)| (x - y).abs()).fold(0.0, f32::max);
    a.iter().zip(b).map(|(a, b)| gap(a, b)).collect()
}

#[test]
fn scenes_look_the_same_wherever_new_layers_start_by_default() {
    let make = |at_comp_start: bool, command: &str, params: &Value| {
        let mut s = session(640, 360);
        s.prefs.general.create_layers_at_comp_start = at_comp_start;
        s.execute("time.set", json!({"time": 1.5})).unwrap();
        s.execute(command, params.clone()).unwrap();
        [0.5, 1.6, 2.5, 3.8].map(|t| picture(&s, t))
    };
    for name in TEMPLATES {
        let params = json!({"template": name});
        let apart = distance(&make(true, "scene3d.template", &params), &make(false, "scene3d.template", &params));
        assert!(apart.iter().all(|d| *d < 1e-3), "{name}: {apart:?}");
    }
    let lit = |at_comp_start: bool| {
        let mut s = session(640, 360);
        s.execute("layer.newPrimitive", json!({"kind": "cube"})).unwrap();
        s.prefs.general.create_layers_at_comp_start = at_comp_start;
        s.execute("time.set", json!({"time": 1.5})).unwrap();
        s.execute("scene3d.lighting", json!({"preset": "sunset"})).unwrap();
        s.execute("scene3d.focus", json!({"blur": 20})).unwrap();
        s.execute("scene3d.cameraMove", json!({"move": "orbit"})).unwrap();
        [0.5, 1.6, 3.8].map(|t| picture(&s, t))
    };
    let apart = distance(&lit(true), &lit(false));
    assert!(apart.iter().all(|d| *d < 1e-3), "{apart:?}");
}

#[test]
fn objects_and_models_start_where_the_setting_says() {
    for at_comp_start in [true, false] {
        let mut s = model_session();
        s.prefs.general.create_layers_at_comp_start = at_comp_start;
        s.execute("time.set", json!({"time": 1.5})).unwrap();
        let wanted = if at_comp_start { Tick::ZERO } else { s.time() };
        let cube = s.execute("layer.newPrimitive", json!({"kind": "cube"})).unwrap();
        let model = s.execute("scene3d.model", json!({"path": fixture("quad.glb")})).unwrap();
        for made in [cube, model] {
            let l = layer(&s, &made["layer"]);
            assert_eq!((l.in_point, l.start_time), (wanted, wanted));
        }
    }
}

#[test]
fn templates_run_inside_a_batch() {
    let mut s = session(1280, 720);
    let steps = s.history.undo.len();
    s.execute(
        "engine.batch",
        json!({"label": "KI", "steps": [
            {"command": "scene3d.template", "params": {"template": "title", "text": "L8"}},
            {"command": "scene3d.cameraMove", "params": {"move": "orbit", "amount": 20}},
            {"command": "scene3d.focus", "params": {"layer": "$1.layer", "blur": 20}}
        ]}),
    )
    .unwrap();
    assert_eq!(s.history.undo.len(), steps + 1);
}

#[test]
fn glass_tints_what_lies_behind_it_and_stays_clear_over_nothing() {
    let mut s = session(640, 360);
    s.execute("layer.new3dPrimitive", json!({"kind": "plane", "width": 200, "height": 200, "position": [200, 180, 200], "baseColor": "#ff2020", "name": "Rot"})).unwrap();
    for x in [200, 440] {
        let ball = s.execute("layer.new3dPrimitive", json!({"kind": "sphere", "radius": 60, "position": [x, 180, 0]})).unwrap()["layer"].clone();
        s.execute("material.preset", json!({"layers": [ball], "preset": "glass", "color": "#ffffff"})).unwrap();
    }
    s.execute("scene3d.lighting", json!({"preset": "studio"})).unwrap();
    let r = Painter::new(&s.project, s.footage.as_ref(), RenderOpts::default());
    let img = r.comp_frame(s.active_comp_id().unwrap(), Tick::ZERO);
    let at = |x: usize, y: usize| img.data[y * img.width as usize + x];
    let (over_red, over_nothing) = (at(200, 190), at(440, 190));
    assert!(over_red[0] > over_red[1] * 1.8, "{over_red:?}");
    assert!(over_nothing[3] < 0.5, "{over_nothing:?}");
    let rim = (380..384).map(|x| at(x, 180)[3]).fold(0.0, f32::max);
    assert!(rim > over_nothing[3], "{rim}");
    assert!(img.data.iter().flatten().all(|v| v.is_finite()));
    assert!(img.data == r.comp_frame(s.active_comp_id().unwrap(), Tick::ZERO).data);
}

#[test]
fn studio_light_gives_metal_more_contrast_than_the_plain_environment() {
    let contrast = |look: u32| {
        let mut s = session(640, 360);
        let ball = s.execute("layer.new3dPrimitive", json!({"kind": "sphere", "radius": 120})).unwrap()["layer"].clone();
        s.execute("material.preset", json!({"layers": [ball], "preset": "metal"})).unwrap();
        let light = s.execute("layer.newLight", json!({"kind": "Environment"})).unwrap()["layer"].clone();
        s.execute("prop.set", json!({"layer": light, "path": "lightOptions/look", "value": look})).unwrap();
        let img = picture(&s, 0.0);
        let inside: Vec<f32> = img.data.iter().filter(|p| p[3] > 0.99).map(|p| p[1]).collect();
        inside.iter().copied().fold(f32::MIN, f32::max) - inside.iter().copied().fold(f32::MAX, f32::min)
    };
    let plain = contrast(0);
    for look in 1..=5 {
        assert!(contrast(look) > plain, "look {look}: {} <= {plain}", contrast(look));
    }
}
