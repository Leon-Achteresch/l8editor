use l8engine_automation::Backend;
use l8engine_engine::render::{Backend as Compositor, LayerCache, RenderOpts, Renderer};
use l8engine_engine::time::Tick;
use rayon::prelude::*;
use serde_json::{Value, json};
use std::time::Instant;

const TITLES: [&str; 3] = ["VORSCHAU", "Bewegung mit Unschärfe", "Ebene für Ebene"];
const SHAPES: [(&str, &str); 4] = [("rect", "#7065ee"), ("ellipse", "#ee6593"), ("rect", "#22c39a"), ("ellipse", "#f0b429")];

fn call(backend: &mut Backend, command: &str, params: Value) -> Value {
    backend.exec(command, params).unwrap_or_else(|error| panic!("{command}: {error}"))
}

fn animate(backend: &mut Backend, layer: &Value, from: [f64; 2], to: [f64; 2]) {
    for (time, value) in [(0.0, from), (5.0, to), (9.8, from)] {
        call(backend, "prop.addKey", json!({"layer":layer,"path":"transform/position","time":time,"value":[value[0],value[1],0]}));
    }
    for (time, value) in [(0.0, 0), (9.8, 180)] {
        call(backend, "prop.addKey", json!({"layer":layer,"path":"transform/rotation","time":time,"value":value}));
    }
}

fn build(kind: &str, clip: Option<&str>, width: f64, height: f64) -> Backend {
    let mut backend = Backend::headless(l8engine_host::session());
    if kind == "demo" {
        call(&mut backend, "file.openDemoProject", json!({}));
        return backend;
    }
    call(&mut backend, "comp.new", json!({"width":width,"height":height,"duration":10,"frameRate":30}));
    if let Some(clip) = clip {
        call(&mut backend, "file.import", json!({"paths":[clip],"addToComp":true}));
    }
    for (index, (shape, fill)) in SHAPES.iter().enumerate() {
        let x = 0.2 + index as f64 * 0.2;
        let layer = call(&mut backend, "layer.newShape", json!({"kind":shape,"size":[width/7.0,width/7.0],"position":[width*x,height*0.3],"fill":fill}))["layer"].clone();
        animate(&mut backend, &layer, [width * x, height * 0.3], [width * (1.0 - x), height * 0.75]);
        call(&mut backend, "layer.setSwitch", json!({"layers":[layer],"switch":"motionBlur","value":true}));
    }
    for (index, text) in TITLES.iter().enumerate() {
        let y = height * (0.3 + index as f64 * 0.22);
        let layer = call(&mut backend, "layer.newText", json!({"text":text,"position":[width/2.0,y],"fill":"#ffffff","size":height/9.0,"justify":"center"}))["layer"].clone();
        animate(&mut backend, &layer, [width * 0.3, y], [width * 0.7, y]);
        call(&mut backend, "layer.setSwitch", json!({"layers":[layer],"switch":"motionBlur","value":true}));
        if index == 0 {
            call(&mut backend, "effect.apply", json!({"layers":[layer],"effect":"ec.stylize.glow"}));
        }
    }
    call(&mut backend, "comp.setSwitch", json!({"switch":"motionBlur","value":true}));
    if kind == "heavy" {
        call(&mut backend, "layer.newAdjustment", json!({"name":"Look"}));
        for effect in ["ec.color.curves", "ec.stylize.glow", "ec.blur.gaussian"] {
            call(&mut backend, "effect.apply", json!({"effect":effect}));
        }
    }
    backend
}

fn measure(backend: &mut Backend, name: &str, workers: usize, frames: u32) {
    let session = backend.session().expect("session");
    let comp = session.active_comp_id().expect("comp");
    let (project, footage, expr) = (session.project.clone(), session.footage.clone(), session.expr.clone());
    let cache = LayerCache::new(256 * 1024 * 1024);
    let opts = RenderOpts { backend: Compositor::Cpu, ..Default::default() };
    let pool = rayon::ThreadPoolBuilder::new().num_threads(workers).build().expect("pool");
    let render = |frame: u32| {
        let mut renderer = Renderer::new(&project, footage.as_ref(), opts);
        renderer.expr = expr.as_deref();
        renderer.cache = Some(&cache);
        renderer.comp_frame(comp, Tick::from_seconds_f64(frame as f64 / 30.0)).to_rgba8_over([0.0; 3])
    };
    let first = Instant::now();
    pool.install(|| render(0));
    let first = first.elapsed();
    let started = Instant::now();
    let bytes: usize = pool.install(|| (1..frames + 1).into_par_iter().with_max_len(1).map(|frame| render(frame).len()).sum());
    let seconds = started.elapsed().as_secs_f64();
    println!("{name} workers={workers} first={:.0}ms fps={:.1} MiB/frame={:.1}", first.as_secs_f64() * 1000.0, frames as f64 / seconds, bytes as f64 / frames as f64 / 1048576.0);
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let clip = args.iter().find_map(|arg| arg.strip_prefix("--clip="));
    let frames = args.iter().find_map(|arg| arg.strip_prefix("--frames=")).and_then(|value| value.parse().ok()).unwrap_or(48);
    let kinds: Vec<&str> = args.iter().find_map(|arg| arg.strip_prefix("--kinds=")).unwrap_or("demo,real,heavy").split(',').collect();
    let workers: Vec<usize> = args.iter().find_map(|arg| arg.strip_prefix("--workers=")).unwrap_or("4,12,20").split(',').filter_map(|value| value.parse().ok()).collect();
    for kind in kinds {
        let mut backend = build(kind, clip, 1920.0, 1080.0);
        for &count in &workers {
            measure(&mut backend, kind, count, frames);
        }
    }
}
