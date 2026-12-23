use super::room;
use super::support::*;
use crate::collab::PREVIEW_LIMIT;
use crate::l8engine::Engine;
use l8engine_engine::keyframe::Value as Amount;
use l8engine_engine::project::{LayerId, Node, Project, PropGroup};
use serde_json::{Value, json};
use std::io::Write;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

const ALLOWED: Duration = Duration::from_secs(40);
const STUCK: Duration = Duration::from_secs(90);
const LAYERS: [(&str, &str); 6] = [
    ("Text", "layer.newText"),
    ("Form", "layer.newShape"),
    ("Kamera", "layer.newCamera"),
    ("Licht", "layer.newLight"),
    ("Körper", "layer.new3dPrimitive"),
    ("Riese", "layer.newSolid"),
];

const SLOWEST: [&str; 7] =
    ["ec.time.echo", "ec.time.pixelmotionblur", "ec.blur.cameralens", "ec.matte.mattechoker", "ec.sim.cchair", "ec.sim.ccbubbles", "ec.sim.ccrainfall"];

type Step = Arc<Mutex<(String, Instant)>>;

fn numbers(group: &PropGroup, path: &str, found: &mut Vec<(String, u64, usize)>) {
    for node in &group.children {
        match node {
            Node::Group(group) => numbers(group, &format!("{path}/{}", group.match_id), found),
            Node::Prop(property) if matches!(property.value, Amount::Scalar(_) | Amount::Vec2(_) | Amount::Vec3(_)) => {
                found.push((format!("{path}/{}", property.match_id), property.uid, property.value.components().len()));
            }
            Node::Prop(_) => {}
        }
    }
}

fn restore(engine: &Engine, wanted: &Arc<Project>) {
    let wanted = wanted.clone();
    let restored = engine.with(move |backend| {
        let session = backend.session().unwrap();
        (session.project, session.history, session.preview_limit) = (wanted, Default::default(), Some(PREVIEW_LIMIT));
        session.bump();
    });
    restored.unwrap().recv().unwrap();
}

fn draw(engine: &Engine, label: String, step: &Step, late: &mut Vec<String>) {
    *step.lock().unwrap() = (label.clone(), Instant::now());
    let start = Instant::now();
    let _ = run(engine, "l8.frame", json!({"time":0.5,"maxSide":1920}));
    must(engine, "l8.snapshot", json!({}));
    if start.elapsed() > ALLOWED {
        late.push(format!("{label}: {:?}", start.elapsed()));
    }
}

fn dressed(name: &str, command: &str) -> (Engine, u64) {
    let engine = studio();
    let base = layer(&engine, "Fläche");
    let params = match name {
        "Text" => json!({"text":"Hallo Welt"}),
        "Form" => json!({"kind":"star","stroke":"#ffffff","strokeWidth":2}),
        "Körper" => json!({"kind":"cube"}),
        "Riese" => json!({"width":16_384,"height":8_192,"color":"#ff0000"}),
        _ => json!({}),
    };
    if matches!(name, "Kamera" | "Licht") {
        must(&engine, "scene3d.make3d", json!({"layers":[base]}));
    }
    let made = must(&engine, command, params)["layer"].as_u64().unwrap();
    if name == "Form" {
        for kind in ["trim", "repeater", "round", "offset", "pucker", "twist", "zigzag", "wiggle", "wiggler", "merge", "gfill", "gstroke", "polygon"] {
            must(&engine, "layer.addShapeItem", json!({"layer":made,"kind":kind}));
        }
        for command in ["shape.dashes.add", "shape.stroke.wave", "shape.stroke.taper"] {
            must(&engine, command, json!({"layer":made}));
        }
    }
    if name == "Text" {
        let animated = json!(["position", "scale", "rotation", "tracking", "blur", "strokeWidth", "lineSpacing", "characterOffset"]);
        must(&engine, "layer.addTextAnimator", json!({"layer":made,"properties":animated}));
    }
    if matches!(name, "Text" | "Riese") {
        must(&engine, "layer.addMask", json!({"layer":made}));
        for style in ["dropShadow", "innerShadow", "outerGlow", "innerGlow", "bevelEmboss", "satin", "stroke"] {
            must(&engine, &format!("layer.style.{style}"), json!({"layers":[made]}));
        }
    }
    (engine, made)
}

fn every_number(name: &str, command: &str, part: usize, step: &Step) -> Vec<String> {
    let (engine, made) = dressed(name, command);
    let clean = project(&engine);
    let mut found = Vec::new();
    numbers(&clean.comps().find_map(|(_, comp)| comp.layer(LayerId(made))).unwrap().props, "", &mut found);
    let mut late = Vec::new();
    for (path, uid, size) in found.into_iter().skip(part).step_by(3) {
        for amount in [1e18, 1e5] {
            restore(&engine, &clean);
            let value = if size == 1 { json!(amount) } else { json!(vec![amount; size]) };
            if run(&engine, "prop.set", json!({"layer":made,"prop":uid,"value":value})).is_ok() {
                draw(&engine, format!("{name} {path} = {amount}"), step, &mut late);
            }
        }
    }
    late
}

fn effects(engine: &Engine) -> Vec<Value> {
    let list = must(engine, "effect.list", json!({}));
    let list = list.as_array().or_else(|| list["effects"].as_array()).unwrap();
    assert!(list.len() > 100, "{}", list.len());
    list.iter().map(|spec| spec["id"].clone()).collect()
}

fn overdo(engine: &Engine, ids: &[Value], step: &Step) -> Vec<String> {
    let base = layer(engine, "Fläche");
    let clean = project(engine);
    let mut late = Vec::new();
    for id in ids {
        restore(engine, &clean);
        if run(engine, "effect.apply", json!({"layers":[base],"effect":id})).is_err() {
            continue;
        }
        let mut found = Vec::new();
        numbers(project(engine).comps().find_map(|(_, comp)| comp.layer(LayerId(base))).unwrap().effects().unwrap(), "", &mut found);
        for (_, uid, size) in found {
            let value = if size == 1 { json!(1e18) } else { json!(vec![1e18; size]) };
            let _ = run(engine, "prop.set", json!({"layer":base,"prop":uid,"value":value}));
        }
        draw(engine, format!("Effekt {id}"), step, &mut late);
    }
    late
}

fn every_effect(part: usize, step: &Step) -> Vec<String> {
    let engine = studio();
    let ids: Vec<Value> = effects(&engine).into_iter().skip(part).step_by(3).collect();
    overdo(&engine, &ids, step)
}

fn slowest_effects_in_full_hd(step: &Step) -> Vec<String> {
    let engine = Engine::start().unwrap();
    must(&engine, "comp.new", json!({"name":"Kino","width":1920,"height":1080,"duration":10,"frameRate":25}));
    overdo(&engine, &SLOWEST.map(Value::from), step)
}

#[test]
fn no_number_can_keep_the_preview_busy_for_good() {
    room::alone();
    let mut jobs = Vec::new();
    for part in 0..3 {
        let step: Step = Arc::new(Mutex::new((String::new(), Instant::now())));
        let seen = step.clone();
        let job = std::thread::spawn(move || {
            room::help();
            let mut late = every_effect(part, &step);
            if part == 0 {
                late.extend(slowest_effects_in_full_hd(&step));
            }
            late.extend(LAYERS.iter().flat_map(|(name, command)| every_number(name, command, part, &step)));
            late
        });
        jobs.push((job, seen));
    }
    while jobs.iter().any(|(job, _)| !job.is_finished()) {
        std::thread::sleep(Duration::from_millis(100));
        for (job, step) in &jobs {
            let (label, since) = step.lock().unwrap().clone();
            if !job.is_finished() && !label.is_empty() && since.elapsed() > STUCK {
                let _ = writeln!(std::io::stderr(), "\nHÄNGT: {label}");
                std::process::abort();
            }
        }
    }
    let late: Vec<String> = jobs.into_iter().flat_map(|(job, _)| job.join().unwrap()).collect();
    assert_eq!(late, Vec::<String>::new());
}
