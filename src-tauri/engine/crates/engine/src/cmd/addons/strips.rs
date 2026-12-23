use serde_json::{Map, Value, json};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use super::{Span, catalog, size_of};
use crate::Session;
use l8engine_project::ItemId;
use l8engine_time::Tick;

const WORKERS: usize = 4;
const STRIP: [u32; 2] = [216, 270];
const STRIP_FRAMES: u32 = 30;
const STRIP_SECONDS: f64 = 4.2;
const FORMATS: [&str; 4] = ["9:16", "4:5", "1:1", "16:9"];
const SHEET_TILE: u32 = 420;
const SHEET_STEPS: [f64; 5] = [0.06, 0.28, 0.5, 0.72, 0.96];

struct Pixels {
    width: u32,
    height: u32,
    rgba: Vec<u8>,
}

impl Pixels {
    fn empty(width: u32, height: u32) -> Pixels {
        Pixels { width, height, rgba: [38, 38, 44, 255].repeat((width * height) as usize) }
    }

    fn put(&mut self, tile: &Pixels, x: u32, y: u32) {
        for row in 0..tile.height.min(self.height.saturating_sub(y)) {
            let count = tile.width.min(self.width.saturating_sub(x)) as usize * 4;
            let from = (row * tile.width * 4) as usize;
            let to = (((y + row) * self.width + x) * 4) as usize;
            self.rgba[to..to + count].copy_from_slice(&tile.rgba[from..from + count]);
        }
    }

    fn save(&self, path: &Path) {
        std::fs::write(path, crate::commands::comp_more::encode_png(&self.rgba, self.width, self.height).unwrap()).unwrap();
    }
}

fn scene(s: &mut Session, name: &str, colors: [&str; 4]) -> u64 {
    let (width, height) = (1200.0, 1500.0);
    let comp = s
        .execute("comp.new", json!({"name": name, "width": 1200, "height": 1500, "frameRate": 30, "duration": 60, "background": colors[0], "open": false}))
        .unwrap()["comp"]
        .as_u64()
        .unwrap();
    s.execute("layer.newSolid", json!({"comp": comp, "color": colors[0]})).unwrap();
    let mut shape = |size: [f64; 2], at: [f64; 2], color: &str| {
        s.execute("layer.newShape", json!({"comp": comp, "kind": "ellipse", "size": [size[0] * width, size[1] * height], "position": [at[0] * width, at[1] * height], "fill": color, "strokeWidth": 0})).unwrap();
    };
    shape([0.26, 0.208], [0.62, 0.36], colors[1]);
    shape([1.3, 0.8], [0.2, 0.98], colors[2]);
    shape([1.5, 0.8], [0.85, 1.12], colors[3]);
    comp
}

fn session() -> (Session, [u64; 4]) {
    let mut s = Session { expr: Some(Arc::new(l8engine_expr::Expressions)), ..Default::default() };
    let scenes = [
        ("Tag", ["#8fd3f4", "#fff2b0", "#5aa469", "#2f6f4f"]),
        ("Abend", ["#ff9a76", "#ffe8b0", "#c0507e", "#35235d"]),
        ("Nacht", ["#1d2b53", "#f4f1de", "#33406b", "#141b34"]),
        ("Wald", ["#c7e9b4", "#fdf6c9", "#41ab5d", "#0b5d3b"]),
    ]
    .map(|(name, colors)| scene(&mut s, name, colors));
    (s, scenes)
}

fn pictures(id: &str, scenes: [u64; 4]) -> Map<String, Value> {
    let values = match id {
        "compare" => json!({"before": scenes[2], "after": scenes[0]}),
        "carousel" => json!({"pictures": scenes}),
        "zoom" => json!({"picture": scenes[1], "point": [0.62, 0.36], "caption": "Genau hier"}),
        "outro" => json!({"picture": scenes[1]}),
        _ => json!({}),
    };
    values.as_object().cloned().unwrap_or_default()
}

fn made(id: &str, format: &str) -> (Session, ItemId, f64) {
    let (mut s, scenes) = session();
    let mut values = pictures(id, scenes);
    values.insert("format".into(), json!(format));
    let made = s.execute("addon.create", json!({"id": id, "values": values})).unwrap_or_else(|error| panic!("{id} {format}: {error}"));
    (s, ItemId(made["comp"].as_u64().unwrap()), made["duration"].as_f64().unwrap())
}

fn shot(s: &Session, comp: ItemId, time: f64, side: u32) -> Pixels {
    let (width, height, rgba) = s.render_rgba8(comp, Tick::from_seconds_f64(time), side).unwrap();
    Pixels { width, height, rgba }
}

fn strip(id: &str) -> Pixels {
    let (s, comp, seconds) = made(id, "4:5");
    let whole = catalog::find(id).is_some_and(|addon| addon.span == Span::Whole);
    let shown = if whole { seconds } else { seconds.min(STRIP_SECONDS) };
    let mut out = Pixels::empty(STRIP[0], STRIP[1] * STRIP_FRAMES);
    for index in 0..STRIP_FRAMES {
        let tile = shot(&s, comp, shown * f64::from(index) / f64::from(STRIP_FRAMES), STRIP[1]);
        out.put(&tile, 0, STRIP[1] * index);
    }
    out
}

fn sheet(id: &str) -> Pixels {
    let columns = SHEET_STEPS.len() as u32;
    let height = |format: &str| {
        let [width, height] = size_of(format);
        SHEET_TILE * height / width.max(height)
    };
    let mut out = Pixels::empty(SHEET_TILE * columns, FORMATS.iter().map(|format| height(format)).sum());
    let mut y = 0;
    for format in FORMATS {
        let (s, comp, seconds) = made(id, format);
        for (index, step) in SHEET_STEPS.iter().enumerate() {
            out.put(&shot(&s, comp, seconds * step, SHEET_TILE), SHEET_TILE * index as u32, y);
        }
        y += height(format);
    }
    out
}

#[test]
#[ignore]
fn render_addon_previews() {
    let folder = std::env::var_os("L8_ADDON_OUT").map_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../target/test-out/addons"), PathBuf::from);
    std::fs::create_dir_all(&folder).unwrap();
    let only = std::env::var("L8_ADDON_ONLY").unwrap_or_default();
    let wanted: Vec<&str> =
        catalog::all().iter().map(|addon| addon.id.as_str()).filter(|id| only.is_empty() || only.split(',').any(|chosen| chosen == *id)).collect();
    let next = AtomicUsize::new(0);
    std::thread::scope(|scope| {
        for _ in 0..WORKERS {
            scope.spawn(|| {
                while let Some(id) = wanted.get(next.fetch_add(1, Ordering::Relaxed)) {
                    strip(id).save(&folder.join(format!("{id}.strip.png")));
                    sheet(id).save(&folder.join(format!("{id}.sheet.png")));
                }
            });
        }
    });
}
