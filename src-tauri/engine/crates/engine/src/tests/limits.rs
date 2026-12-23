//! Sizes, frame rates and motion-blur samples stay within the project limits when a project is
//! opened and when a command sets them (#788).

use l8engine_project::{ItemKind, limits};
use l8engine_render::RenderOpts;
use l8engine_time::{FrameRate, Tick};
use serde_json::{Value, json};

use crate::{Event, Session};

fn tmp(name: &str) -> String {
    let d = std::env::temp_dir().join(format!("l8engine-limits-tests-{}", std::process::id()));
    std::fs::create_dir_all(&d).unwrap();
    d.join(name).to_string_lossy().to_string()
}

#[test]
fn a_frame_too_large_to_render_is_refused_and_large_formats_still_work() {
    let mut s = Session::default();
    for (width, height) in [(16_384, 8_192), (30_000, 4_000), (12_000, 10_000)] {
        s.execute("comp.new", json!({"width": width, "height": height, "duration": 1})).unwrap();
        let comp = s.active_comp().unwrap();
        assert_eq!((comp.width, comp.height), (width, height));
    }
    let before = s.project.clone();
    for (command, params) in [
        ("comp.new", json!({"width": 30_000, "height": 30_000})),
        ("comp.settings", json!({"width": 30_000, "height": 30_000})),
        ("comp.scale", json!({"factor": 2.0})),
        ("comp.saveFrameAs", json!({"path": tmp("large.png"), "scale": 4.0})),
        ("comp.copyFrame", json!({"scale": 4.0})),
    ] {
        let error = s.execute(command, params).unwrap_err().to_string();
        assert!(error.contains("px is too large") || error.contains("GB of memory"), "{command}: {error}");
    }
    assert!(std::sync::Arc::ptr_eq(&s.project, &before));
    s.render_rgba8(s.active_comp_id().unwrap(), Tick::ZERO, 32).unwrap();
}

#[test]
fn an_opened_project_above_the_frame_limit_stays_editable_and_renders_smaller() {
    let mut s = Session::default();
    s.execute("comp.new", json!({"width": 64, "height": 64, "duration": 1})).unwrap();
    s.execute("layer.newSolid", json!({"color": "#ff0000"})).unwrap();
    let text = tamper(&s.project.to_file_json().unwrap(), "Comp", |c| (c["width"], c["height"]) = (json!(30_000), json!(30_000)));
    let path = tmp("Large.ecproj");
    std::fs::write(&path, text).unwrap();
    s.execute("file.open", json!({"path": path})).unwrap();
    let comp = s.active_comp_id().unwrap();
    s.execute("comp.settings", json!({"name": "Renamed"})).unwrap();
    s.execute("edit.selectAll", json!({})).unwrap();
    s.execute("edit.duplicate", json!({})).unwrap();
    s.execute("layer.newSolid", json!({"color": "#00ff00"})).unwrap();
    s.execute("layer.precompose", json!({"name": "Nested"})).unwrap();
    assert!(s.execute("comp.new", json!({"width": 30_000, "height": 30_001})).is_ok());
    let error = s.execute("comp.saveFrameAs", json!({"path": tmp("huge.png"), "scale": 4.0})).unwrap_err().to_string();
    assert!(error.contains("GB of memory"), "{error}");
    assert_eq!(s.render_rgba8(comp, Tick::ZERO, 50).unwrap().0, 50);
}

#[test]
fn a_composition_lasts_a_day_at_most_and_hours_of_film_can_be_analyzed() {
    let mut s = Session::default();
    s.execute("comp.new", json!({"width": 16, "height": 16, "duration": 24 * 3600, "frameRate": 60})).unwrap();
    for (command, params) in [("comp.new", json!({"duration": 1e9, "frameRate": 1000})), ("comp.settings", json!({"duration": 86_500}))] {
        let error = s.execute(command, params).unwrap_err().to_string();
        assert!(error.contains("at most 24 hours"), "{command}: {error}");
    }
    let hours = |h: i64| Tick(h * 3600 * l8engine_time::TICKS_PER_SECOND);
    assert_eq!(limits::analysis_times(FrameRate::FPS_60, Tick::ZERO, hours(6)).unwrap().len(), 6 * 3600 * 60 + 1);
    assert!(limits::analysis_times(FrameRate::FPS_60, Tick::ZERO, hours(24)).unwrap_err().contains("choose a shorter range"));
}

#[test]
fn an_opened_project_of_any_length_keeps_it_and_refuses_to_analyze_all_of_it() {
    let mut s = Session::default();
    s.execute("comp.new", json!({"width": 64, "height": 64, "duration": 1, "frameRate": 60})).unwrap();
    s.execute("layer.newSolid", json!({"color": "#ff0000"})).unwrap();
    let end = 1_000 * 3600 * l8engine_time::TICKS_PER_SECOND;
    let text = tamper(&s.project.to_file_json().unwrap(), "Comp", |c| {
        c["duration"] = json!(end);
        c["work_area"] = json!([0, end]);
        c["layers"][0]["out_point"] = json!(end);
    });
    let path = tmp("Long.ecproj");
    std::fs::write(&path, text).unwrap();
    s.execute("file.open", json!({"path": path})).unwrap();
    let layer = s.active_comp().unwrap().layers[0].id.0;
    s.execute("comp.settings", json!({"name": "Renamed"})).unwrap();
    s.execute("track.new", json!({"layer": layer})).unwrap();
    s.execute("mask.new", json!({"layer": layer, "vertices": [[8, 8], [40, 8], [40, 40]]})).unwrap();
    for effect in [l8engine_effects::warp_stab::ID, l8engine_effects::camera_tracker::ID] {
        s.execute("effect.apply", json!({"layers": [layer], "effect": effect})).unwrap();
    }
    for (command, params) in [
        ("layer.sceneEditDetection", json!({"layer": layer, "mode": "detect"})),
        ("layer.autoTrace", json!({"layer": layer, "timeSpan": "workArea"})),
        ("track.analyze", json!({"layer": layer})),
        ("track.mask", json!({"layer": layer})),
        ("warp.analyze", json!({"layer": layer})),
        ("camera.analyze", json!({"layer": layer})),
    ] {
        let error = s.execute(command, params).unwrap_err().to_string();
        assert!(error.contains("choose a shorter range"), "{command}: {error}");
    }
    assert_eq!(s.active_comp().unwrap().duration, Tick(end));
    assert_eq!(s.active_comp().unwrap().layers[0].out_point, Tick(end));
}

#[test]
fn an_analysis_too_large_for_the_project_is_refused_before_it_starts() {
    let mut s = Session::default();
    s.execute("comp.new", json!({"width": 64, "height": 64, "duration": 9 * 3600, "frameRate": 60})).unwrap();
    let layer = s.execute("layer.newSolid", json!({"color": "#ff0000"})).unwrap()["layer"].clone();
    for effect in [l8engine_effects::warp_stab::ID, l8engine_effects::camera_tracker::ID] {
        s.execute("effect.apply", json!({"layers": [layer], "effect": effect})).unwrap();
    }
    s.execute("track.new", json!({"layer": layer})).unwrap();
    s.execute("mask.new", json!({"layer": layer, "vertices": vec![[8, 8]; 60]})).unwrap();
    let before = (s.project.clone(), s.history.undo.len());
    for command in ["warp.analyze", "camera.analyze", "track.mask"] {
        let error = s.execute(command, json!({"layer": layer})).unwrap_err().to_string();
        assert!(error.contains("too large for this project") && error.contains("choose a shorter range"), "{command}: {error}");
    }
    assert!(std::sync::Arc::ptr_eq(&s.project, &before.0));
    assert_eq!(s.history.undo.len(), before.1);
    assert!(!s.is_warp_analyzing() && !s.is_camera_analyzing() && !s.is_mask_tracking());
}

#[test]
fn an_expression_becomes_keyframes_up_to_the_end_of_the_composition() {
    let mut s = Session::default();
    s.expr = Some(std::sync::Arc::new(l8engine_expr::Expressions));
    s.execute("comp.new", json!({"width": 16, "height": 16, "duration": 2, "frameRate": 10})).unwrap();
    let layer = s.execute("layer.newText", json!({"text": "Hallo"})).unwrap()["layer"].clone();
    let convert = |s: &mut Session, path: &str, expression: &str| {
        s.execute("prop.setExpression", json!({"layer": layer, "path": path, "expression": expression})).unwrap();
        s.execute("prop.convertExpressionToKeyframes", json!({"layer": layer, "path": path}))
    };
    s.edit("Longer Layer", None, |project, _| {
        let comp = *project.comps().next().unwrap().0;
        project.comp_mut(comp).unwrap().layers.iter_mut().next().unwrap().out_point = Tick::from_seconds_f64(500.0);
        Ok(())
    })
    .unwrap();
    assert_eq!(convert(&mut s, "transform/rotation", "time * 10").unwrap(), json!(20));
    s.execute("comp.settings", json!({"duration": 200})).unwrap();
    let before = s.project.clone();
    let error = convert(&mut s, "text/sourceText", "'x'.repeat(200000)").unwrap_err().to_string();
    assert!(error.contains("too much text"), "{error}");
    let keys = |project: &l8engine_project::Project| project.comps().next().unwrap().1.layers[0].props.prop("text/sourceText").unwrap().keys.len();
    assert_eq!((keys(&before), keys(&s.project)), (0, 0));
    assert_eq!(convert(&mut s, "text/sourceText", "'Zeile ' + Math.floor(time)").unwrap(), json!(2_000));
}

/// The saved project with `edit` applied to the JSON of every item of kind `kind`.
fn tamper(text: &str, kind: &str, edit: impl Fn(&mut Value)) -> String {
    let mut v: Value = serde_json::from_str(text).unwrap();
    let items = v["items"].as_object_mut().unwrap();
    for it in items.values_mut().filter(|it| it["kind"]["type"] == kind) {
        edit(&mut it["kind"]);
    }
    serde_json::to_string(&v).unwrap()
}

/// A project whose comp is 4 billion × 0 px at 10^18 fps, -5 s long with 4 billion motion-blur
/// samples, holding a solid of 4 billion px.
fn hostile_project() -> String {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name": "Main", "width": 64, "height": 32, "frameRate": 30, "duration": 2})).unwrap();
    s.execute("layer.newSolid", json!({"color": "#ff0000", "width": 64, "height": 2})).unwrap();
    let text = s.project.to_file_json().unwrap();
    let text = tamper(&text, "Comp", |c| {
        c["width"] = json!(4_000_000_000u64);
        c["height"] = json!(0);
        c["frame_rate"] = json!({"num": 1_000_000_000_000_000_000i64, "den": 1});
        c["duration"] = json!(-5);
        c["motion_blur_samples"] = json!(4_000_000_000u64);
    });
    tamper(&text, "Solid", |so| so["width"] = json!(4_000_000_000u64))
}

#[test]
fn a_hostile_project_opens_within_the_limits_and_says_what_changed() {
    let json_path = tmp("Hostile.ecproj");
    let text = hostile_project();
    std::fs::write(&json_path, &text).unwrap();
    let xml_path = tmp("Hostile.ecprojx");
    std::fs::write(&xml_path, crate::xml_project::to_xml(&text).unwrap()).unwrap();
    for path in [json_path, xml_path] {
        let mut s = Session::default();
        let r = s.execute("file.open", json!({"path": path})).unwrap();
        let repaired = r["repaired"].as_array().unwrap();
        assert!(repaired.iter().any(|n| n.as_str().unwrap().contains("4000000000 × 0 px → 30000 × 1 px")), "{path}: {repaired:?}");
        let toast = s.drain_events().into_iter().any(|e| matches!(e, Event::Toast { message, .. } if message.contains("outside L8 Engine's limits")));
        assert!(toast, "{path}");
        let (cid, c) = s.project.comps().next().map(|(id, c)| (*id, c.clone())).unwrap();
        assert_eq!((c.width, c.height), (limits::MAX_SIZE, 1));
        assert_eq!(c.frame_rate.as_f64(), limits::MAX_FPS);
        assert_eq!(c.duration, c.frame_rate.frame_duration(), "at least one frame");
        assert_eq!(c.work_area, (Tick::ZERO, c.duration));
        assert_eq!(c.motion_blur_samples, limits::MOTION_BLUR_SAMPLES.1);
        let solid = s.project.items.values().find_map(|i| if let ItemKind::Solid(so) = &i.kind { Some(so.clone()) } else { None }).unwrap();
        assert_eq!((solid.width, solid.height), (limits::MAX_SIZE, 2));
        // The comp renders at Full resolution, at its (capped) size.
        let img = s.render(cid, Tick::ZERO, RenderOpts { scale: 1.0, ..Default::default() });
        assert_eq!((img.width, img.height), (limits::MAX_SIZE, 1));
    }
}

#[test]
fn a_project_within_the_limits_opens_unchanged() {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name": "Main", "width": 64, "height": 32, "frameRate": 24, "duration": 2})).unwrap();
    let text = s.project.to_file_json().unwrap();
    let (p, notes) = l8engine_project::Project::from_json_repaired(&text).unwrap();
    assert!(notes.is_empty(), "{notes:?}");
    assert_eq!(p, *s.project);
}

#[test]
fn commands_cap_sizes_at_30000_px() {
    let mut s = Session::default();
    // 2^32 + 10 used to wrap to 10 px.
    s.execute("comp.new", json!({"name": "Main", "width": 4_294_967_306u64, "height": 32, "pixelAspect": 1e9})).unwrap();
    let c = s.active_comp().unwrap().clone();
    assert_eq!((c.width, c.height, c.pixel_aspect), (limits::MAX_SIZE, 32, limits::MAX_PIXEL_ASPECT));
    s.execute("comp.settings", json!({"width": 64, "height": 4_294_967_306u64})).unwrap();
    assert_eq!((s.active_comp().unwrap().width, s.active_comp().unwrap().height), (64, limits::MAX_SIZE));
    // New Solid: 0 and 4 billion px are brought to 1 and 30,000; the layer matches its solid.
    s.execute("layer.newSolid", json!({"width": 0, "height": 4_000_000_000u64})).unwrap();
    let solid = |s: &Session| s.project.items.values().find_map(|i| if let ItemKind::Solid(so) = &i.kind { Some(so.clone()) } else { None }).unwrap();
    assert_eq!((solid(&s).width, solid(&s).height), (1, limits::MAX_SIZE));
    // Layer Settings on the new (selected) solid layer.
    s.execute("layer.settings", json!({"width": 4_000_000_000u64, "height": 8})).unwrap();
    assert_eq!((solid(&s).width, solid(&s).height), (limits::MAX_SIZE, 8));
    s.execute("file.importSolid", json!({"width": 99_999_999, "height": 4})).unwrap();
    assert!(s.project.items.values().any(|i| matches!(&i.kind, ItemKind::Solid(so) if (so.width, so.height) == (limits::MAX_SIZE, 4))));
    // A placeholder can't ask for a huge frame or a zero frame rate either.
    s.execute("file.importPlaceholder", json!({"width": 4_000_000_000u64, "height": 8, "frameRate": 0})).unwrap();
    let f = s.project.items.values().find_map(|i| if let ItemKind::Footage(f) = &i.kind { Some(f.clone()) } else { None }).unwrap();
    assert_eq!((f.width, f.height, f.frame_rate), (limits::MAX_SIZE, 8, FrameRate::FPS_29_97));
}

#[test]
fn a_project_with_a_precomp_cycle_opens_adds_and_renders_without_running_out_of_stack() {
    // Comps A and B nest each other (a damaged file); C is unrelated. Checking whether A
    // contains C walked the A ⇄ B cycle until the stack ran out (#1237).
    let mut s = Session::default();
    let mut ids = vec![];
    for name in ["A", "B", "C"] {
        s.execute("comp.new", json!({"name": name, "width": 32, "height": 32, "frameRate": 30, "duration": 1})).unwrap();
        ids.push(s.active_comp_id().unwrap());
    }
    let (a, b, c) = (ids[0], ids[1], ids[2]);
    {
        let proj = std::sync::Arc::make_mut(&mut s.project);
        for (outer, inner) in [(a, b), (b, a)] {
            let comp = proj.comp(outer).unwrap().clone();
            let l = l8engine_project::build::layer(proj, &comp, "pre", l8engine_project::LayerSource::Comp { item: inner }, (32, 32), None);
            let ItemKind::Comp(cc) = &mut proj.item_mut(outer).unwrap().kind else { panic!("comp") };
            std::sync::Arc::make_mut(cc).layers.push(l);
        }
    }
    let path = tmp("cycle.ecproj");
    std::fs::write(&path, s.project.to_file_json().unwrap()).unwrap();
    let mut t = Session::default();
    t.execute("file.open", json!({"path": path})).unwrap();
    t.open_comp(c);
    // Adding A into C asks whether A contains C: it doesn't, so the layer goes in.
    let r = t.execute("layer.addItem", json!({"comp": c.0, "item": a.0})).unwrap();
    assert!(r["layer"].as_u64().is_some(), "{r}");
    // Adding C into A would nest C in itself through A: refused, as before.
    assert!(t.execute("layer.addItem", json!({"comp": a.0, "item": c.0})).is_err());
    // C renders: inside A the renderer skips B's copy of A instead of looping.
    let img = t.render(c, Tick::ZERO, RenderOpts { scale: 1.0, ..Default::default() });
    assert_eq!((img.width, img.height), (32, 32));
}
