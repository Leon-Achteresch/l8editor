use l8engine_project::ItemId;
use l8engine_time::Tick;
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};

use crate::Session;

const WIDTH: u32 = 960;
const HEIGHT: u32 = 540;
const SECONDS: f64 = 2.0;
const WORKERS: usize = 4;
const STRIP_WIDTH: u32 = 192;
const STRIP_FRAMES: u32 = 24;
const SHEET_STEPS: [f64; 4] = [0.08, 0.35, 0.65, 0.98];
const STYLED_TEXT: [&str; 16] = [
    "lookGlow",
    "lookNeon",
    "lookRgb",
    "lookRough",
    "lookSticker",
    "lookOutline",
    "lookEmboss",
    "lookStopMotion",
    "lookGold",
    "shadowSoft",
    "shadowHard",
    "shadowRetro",
    "gradientSunset",
    "gradientOcean",
    "gradientCandy",
    "gradientFlow",
];

const RAISED: [&str; 8] = ["lookRough", "lookSticker", "lookOutline", "lookEmboss", "lookStopMotion", "shadowSoft", "shadowHard", "shadowRetro"];

#[derive(Clone, Copy, PartialEq)]
enum Subject {
    Text,
    Shape,
    Picture,
}

fn id(value: &Value, key: &str) -> u64 {
    value[key].as_u64().unwrap()
}

fn comp(s: &mut Session, name: &str, size: [u32; 2], background: &str) -> u64 {
    id(
        &s.execute("comp.new", json!({"name": name, "width": size[0], "height": size[1], "frameRate": 24, "duration": SECONDS, "background": background}))
            .unwrap(),
        "comp",
    )
}

fn scenery(s: &mut Session, size: [u32; 2]) -> u64 {
    let scene = comp(s, "Szene", size, "#ff9a76");
    let [w, h] = size.map(f64::from);
    s.execute("layer.newSolid", json!({"color": "#ff9a76", "width": size[0], "height": size[1]})).unwrap();
    for (share, diameter, color) in [
        ([0.66, 0.42], [0.24, 0.24], "#ffe8b0"),
        ([0.2, 1.05], [1.1, 0.95], "#c0507e"),
        ([0.85, 1.2], [1.2, 1.0], "#7a3a86"),
        ([0.4, 1.35], [1.5, 0.95], "#35235d"),
    ] {
        let side = if diameter[0] == diameter[1] { h.min(w) } else { w };
        s.execute("layer.newShape", json!({"kind": "ellipse", "size": [diameter[0] * side, diameter[1] * if diameter[0] == diameter[1] { side } else { h }], "position": [share[0] * w, share[1] * h], "fill": color, "strokeWidth": 0}))
            .unwrap();
    }
    scene
}

fn tint(category: &str) -> &'static str {
    match category {
        "Ausblenden" => "#ff8a65",
        "Betonen" => "#a78bfa",
        "Schleife" => "#5ad1e6",
        _ => "#b8f03c",
    }
}

fn backdrop(preset: &str) -> &'static str {
    if RAISED.contains(&preset) { "#7466e8" } else { "#17181c" }
}

fn stage(subject: Subject, preset: &str, category: &str) -> (Session, u64, u64) {
    let mut s = Session { expr: Some(std::sync::Arc::new(l8engine_expr::Expressions)), ..Default::default() };
    let scene = (subject == Subject::Picture).then(|| scenery(&mut s, if preset == "lookBackdrop" { [540, 960] } else { [WIDTH, HEIGHT] }));
    let main = comp(&mut s, "Vorschau", [WIDTH, HEIGHT], backdrop(preset));
    let layer = match (subject, scene) {
        (Subject::Picture, Some(scene)) => {
            let layer = id(&s.execute("layer.addItem", json!({"comp": main, "item": scene, "time": 0.0})).unwrap(), "layer");
            if preset == "lookBackdrop" {
                s.execute("prop.set", json!({"layer": layer, "path": "transform/scale", "value": [56.25, 56.25]})).unwrap();
            }
            layer
        }
        (Subject::Text, _) => {
            let (words, size, shift) = match preset {
                "counter" => ("2.480", 150, 50),
                _ if RAISED.contains(&preset) => ("Aa", 330, 118),
                _ => ("Hallo Welt", 150, 50),
            };
            id(
                &s.execute(
                    "layer.newText",
                    json!({"text": words, "size": size, "fill": "#ffffff", "fauxBold": true, "justify": "center", "position": [WIDTH / 2, HEIGHT / 2 + shift]}),
                )
                .unwrap(),
                "layer",
            )
        }
        _ => id(
            &s.execute(
                "layer.newShape",
                json!({"kind": "rounded", "size": [330, 230], "position": [WIDTH / 2, HEIGHT / 2], "fill": tint(category), "strokeWidth": 0}),
            )
            .unwrap(),
            "layer",
        ),
    };
    (s, main, layer)
}

fn timed(preset: &Value) -> Value {
    let length = preset["duration"].as_f64().unwrap_or(SECONDS);
    match preset["mode"].as_str().unwrap() {
        "in" => json!({"time": 0.0, "duration": length.min(1.5)}),
        "out" => json!({"time": (SECONDS - 0.2 - length.min(1.5)).max(0.0), "duration": length.min(1.5)}),
        "accent" => json!({"time": 0.4, "duration": length.min(1.4)}),
        "loop" => json!({"duration": SECONDS / (SECONDS / length).round().max(1.0)}),
        _ => json!({}),
    }
}

fn applied(subject: Subject, preset: &Value) -> Option<(Session, u64, [f64; 2])> {
    let name = preset["id"].as_str().unwrap();
    let (mut s, main, layer) = stage(subject, name, preset["category"].as_str().unwrap());
    let mut params = json!({"layers": [layer], "preset": name});
    if preset["category"] != "Hintergrund" {
        params.as_object_mut().unwrap().extend(timed(preset).as_object().unwrap().clone());
    }
    let done = s.execute("motion.apply", params).ok()?;
    let span = [done["start"].as_f64().unwrap_or(0.0), done["end"].as_f64().unwrap_or(SECONDS)];
    Some((s, main, span))
}

fn frames(s: &Session, main: u64, times: impl Iterator<Item = f64>) -> Vec<u8> {
    times.flat_map(|time| s.render_rgba8(ItemId(main), Tick::from_seconds_f64(time), STRIP_WIDTH).unwrap().2).collect()
}

fn difference(a: &[u8], b: &[u8]) -> f64 {
    a.iter().zip(b).map(|(x, y)| f64::from(x.abs_diff(*y))).sum()
}

fn poster(strip: &[u8], mode: &str) -> usize {
    let frames: Vec<&[u8]> = strip.chunks(strip.len() / STRIP_FRAMES as usize).collect();
    let rest = if mode == "in" { frames[frames.len() - 1] } else { frames[0] };
    let ground: Vec<u8> = rest[..4].iter().copied().cycle().take(rest.len()).collect();
    let full = difference(rest, &ground).max(1.0);
    let score = |frame: &[u8]| {
        let ink = difference(frame, &ground) / full;
        difference(frame, rest) * (ink / 0.45).min(1.0).powi(2) * (2.0 / ink.max(1e-6)).min(1.0).powi(4)
    };
    let best = frames.iter().enumerate().map(|(index, frame)| (index, score(frame))).max_by(|a, b| a.1.total_cmp(&b.1).then(b.0.cmp(&a.0)));
    best.filter(|(_, score)| *score > 0.0).map_or(frames.len() / 2, |(index, _)| index)
}

fn save(folder: &Path, name: &str, pixels: &[u8]) {
    let height = pixels.len() as u32 / 4 / STRIP_WIDTH;
    std::fs::write(folder.join(name), crate::commands::comp_more::encode_png(pixels, STRIP_WIDTH, height).unwrap()).unwrap();
}

fn hero(preset: &Value) -> Subject {
    let name = preset["id"].as_str().unwrap();
    match (preset["applies"].as_str().unwrap(), preset["category"].as_str().unwrap()) {
        ("text", _) | (_, "Text") => Subject::Text,
        ("shape", _) => Subject::Shape,
        ("picture", _) | (_, "Kamera") => Subject::Picture,
        ("comp", _) => Subject::Text,
        _ if STYLED_TEXT.contains(&name) => Subject::Text,
        _ if preset["mode"] == "look" => Subject::Picture,
        _ => Subject::Shape,
    }
}

#[test]
#[ignore]
fn render_motion_previews() {
    let folder =
        std::env::var_os("L8_MOTION_OUT").map_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../target/test-out/motion"), PathBuf::from);
    std::fs::create_dir_all(&folder).unwrap();
    let only = std::env::var("L8_MOTION_ONLY").unwrap_or_default();
    let presets = Session::default().execute("motion.presets", json!({})).unwrap();
    let wanted: Vec<&Value> = presets.as_array().unwrap().iter().filter(|preset| only.is_empty() || only.split(',').any(|id| preset["id"] == id)).collect();
    let next = AtomicUsize::new(0);
    let posters = Mutex::new(BTreeMap::new());
    std::thread::scope(|scope| {
        for _ in 0..WORKERS {
            scope.spawn(|| {
                while let Some(preset) = wanted.get(next.fetch_add(1, Ordering::Relaxed)) {
                    let chosen = render(&folder, preset);
                    posters.lock().unwrap().insert(preset["id"].as_str().unwrap().to_string(), chosen);
                }
            });
        }
    });
    if only.is_empty() {
        std::fs::write(folder.join("posters.json"), serde_json::to_string_pretty(&*posters.lock().unwrap()).unwrap() + "\n").unwrap();
    }
}

fn render(folder: &Path, preset: &Value) -> usize {
    let name = preset["id"].as_str().unwrap();
    let (s, main, _) = applied(hero(preset), preset).unwrap_or_else(|| panic!("{name} passt nicht zur Vorschau"));
    let strip = frames(&s, main, (0..STRIP_FRAMES).map(|frame| f64::from(frame) * SECONDS / f64::from(STRIP_FRAMES)));
    save(folder, &format!("{name}.strip.png"), &strip);
    let mut sheet = Vec::new();
    for subject in [Subject::Text, Subject::Shape, Subject::Picture] {
        match applied(subject, preset) {
            Some((s, main, [from, to])) => sheet.extend(frames(&s, main, SHEET_STEPS.iter().map(|step| from + (to - from) * step))),
            None => sheet.resize(sheet.len() + (STRIP_WIDTH * STRIP_WIDTH * HEIGHT / WIDTH * 4) as usize * SHEET_STEPS.len(), 40),
        }
    }
    save(folder, &format!("{name}.sheet.png"), &sheet);
    poster(&strip, preset["mode"].as_str().unwrap())
}
