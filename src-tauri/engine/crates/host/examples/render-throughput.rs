use l8engine_engine::Session;
use l8engine_engine::render::{Backend as Compositor, LayerCache, RenderOpts, Renderer};
use l8engine_engine::time::Tick;
use l8engine_project::ItemKind;
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::Instant;

const TITLES: [&str; 3] = ["VORSCHAU", "Bewegung mit Unschärfe", "Ebene für Ebene"];
const SHAPES: [(&str, &str); 4] = [("rect", "#7065ee"), ("ellipse", "#ee6593"), ("rect", "#22c39a"), ("ellipse", "#f0b429")];

const COMP_FRAMES: u32 = 300;

fn call(session: &mut Session, command: &str, params: Value) -> Value {
    session.execute(command, params).unwrap_or_else(|error| panic!("{command}: {error}"))
}

fn animate(session: &mut Session, layer: &Value, from: [f64; 2], to: [f64; 2]) {
    for (time, value) in [(0.0, from), (5.0, to), (9.8, from)] {
        call(session, "prop.addKey", json!({"layer":layer,"path":"transform/position","time":time,"value":[value[0],value[1],0]}));
    }
    for (time, value) in [(0.0, 0), (9.8, 180)] {
        call(session, "prop.addKey", json!({"layer":layer,"path":"transform/rotation","time":time,"value":value}));
    }
}

fn build(kind: &str, clip: Option<&str>, width: f64, height: f64) -> Session {
    let mut session = l8engine_host::session();
    if kind == "demo" {
        call(&mut session, "file.openDemoProject", json!({}));
        return session;
    }
    call(&mut session, "comp.new", json!({"width":width,"height":height,"duration":10,"frameRate":30}));
    if let Some(clip) = clip {
        call(&mut session, "file.import", json!({"paths":[clip],"addToComp":true}));
    }
    call(&mut session, "layer.newSolid", json!({"name":"Tönung","color":"#101828","width":width,"height":height}));
    call(&mut session, "prop.set", json!({"path":"transform/opacity","value":if clip.is_some() { 25 } else { 100 }}));
    for (index, (shape, fill)) in SHAPES.iter().enumerate() {
        let x = 0.2 + index as f64 * 0.2;
        let layer =
            call(&mut session, "layer.newShape", json!({"kind":shape,"size":[width/7.0,width/7.0],"position":[width*x,height*0.3],"fill":fill}))["layer"]
                .clone();
        animate(&mut session, &layer, [width * x, height * 0.3], [width * (1.0 - x), height * 0.75]);
        call(&mut session, "layer.setSwitch", json!({"layers":[layer],"switch":"motionBlur","value":true}));
    }
    for (index, text) in TITLES.iter().enumerate() {
        let y = height * (0.3 + index as f64 * 0.22);
        let layer =
            call(&mut session, "layer.newText", json!({"text":text,"position":[width/2.0,y],"fill":"#ffffff","size":height/9.0,"justify":"center"}))["layer"]
                .clone();
        animate(&mut session, &layer, [width * 0.3, y], [width * 0.7, y]);
        call(&mut session, "layer.setSwitch", json!({"layers":[layer],"switch":"motionBlur","value":true}));
        if index == 0 {
            call(&mut session, "effect.apply", json!({"layers":[layer],"effect":"ec.stylize.glow"}));
        }
    }
    call(&mut session, "comp.setSwitch", json!({"switch":"motionBlur","value":true}));
    if kind == "heavy" || kind == "look" {
        let layer = call(&mut session, "layer.newAdjustment", json!({"name":"Look"}))["layer"].clone();
        for effect in ["ec.color.curves", "ec.stylize.glow", "ec.blur.gaussian"] {
            call(&mut session, "effect.apply", json!({"effect":effect}));
        }
        if kind == "look" {
            call(&mut session, "prop.set", json!({"layer":layer,"path":"effects/#1/rgb","value":"0,0 0.25,0.2 0.75,0.82 1,1"}));
            call(&mut session, "prop.set", json!({"layer":layer,"path":"effects/#2/radius","value":40}));
            call(&mut session, "prop.set", json!({"layer":layer,"path":"effects/#3/blurriness","value":8}));
        }
    }
    session
}

fn measure(session: &mut Session, name: &str, workers: usize, frames: u32, rounds: u32) {
    let comp = session.active_comp_id().expect("comp");
    let (project, footage, expr) = (session.project.clone(), session.footage.clone(), session.expr.clone());
    let opts = RenderOpts { backend: Compositor::Cpu, ..Default::default() };
    let pool = rayon::ThreadPoolBuilder::new().num_threads(workers).build().expect("pool");
    let mut rates = vec![];
    for round in 0..rounds {
        let cache = LayerCache::new(256 * 1024 * 1024);
        let start = round * frames % COMP_FRAMES.saturating_sub(frames).max(1);
        let render = |frame: u32| {
            let mut renderer = Renderer::new(&project, footage.as_ref(), opts);
            renderer.expr = expr.as_deref();
            renderer.cache = Some(&cache);
            renderer.comp_frame(comp, Tick::from_seconds_f64(frame as f64 / 30.0)).to_rgba8_over([0.0; 3])
        };
        pool.install(|| render(start));
        let next = AtomicU32::new(start + 1);
        let started = Instant::now();
        pool.broadcast(|_| {
            loop {
                let frame = next.fetch_add(1, Ordering::Relaxed);
                if frame > start + frames {
                    break;
                }
                std::hint::black_box(render(frame));
            }
        });
        rates.push(frames as f64 / started.elapsed().as_secs_f64());
    }
    rates.sort_by(f64::total_cmp);
    println!("{name} Worker={workers} FPS={:.1} (Mitte {:.1})", rates[rates.len() - 1], rates[rates.len() / 2]);
}

fn profile(session: &mut Session, name: &str, frames: u32) {
    let comp = session.active_comp_id().expect("comp");
    let (project, footage, expr) = (session.project.clone(), session.footage.clone(), session.expr.clone());
    let cache = LayerCache::new(256 * 1024 * 1024);
    let opts = RenderOpts { backend: Compositor::Cpu, ..Default::default() };
    let pool = rayon::ThreadPoolBuilder::new().num_threads(1).build().expect("pool");
    let mut times: BTreeMap<String, Vec<f64>> = BTreeMap::new();
    for frame in 0..frames {
        let timings = std::sync::Mutex::new(Vec::new());
        let mut renderer = Renderer::new(&project, footage.as_ref(), opts);
        renderer.expr = expr.as_deref();
        renderer.cache = Some(&cache);
        renderer.profile = Some(&timings);
        let started = Instant::now();
        let image = pool.install(|| renderer.comp_frame(comp, Tick::from_seconds_f64(frame as f64 / 30.0)));
        let rendered = started.elapsed().as_secs_f64() * 1000.0;
        std::hint::black_box(pool.install(|| image.to_rgba8_over([0.0; 3])));
        let total = started.elapsed().as_secs_f64() * 1000.0;
        if frame == 0 {
            continue;
        }
        let mut add = |key: String, ms: f64| times.entry(key).or_default().push(ms);
        add("= gesamt".into(), total);
        add("= rgba8".into(), total - rendered);
        for timing in timings.into_inner().expect("timings") {
            let effects: f64 = timing.effects.iter().map(|(_, ms)| ms).sum();
            add(format!("{} Quelle", timing.layer), timing.process_ms - effects);
            add(format!("{} Platzieren", timing.layer), timing.composite_ms);
            for (id, ms) in &timing.effects {
                add(format!("{} {id}", timing.layer), *ms);
            }
        }
    }
    println!("{name}, 1 Thread, ms je Bild (schnellstes, mittleres)");
    for (key, mut values) in times {
        values.sort_by(f64::total_cmp);
        println!("  {key}: {:.2} {:.2}", values[0], values[values.len() / 2]);
    }
}

fn decode(session: &mut Session, workers: usize, frames: u32) {
    let footage = session.footage.clone();
    let (item, clip) = session
        .project
        .items
        .iter()
        .find_map(|(id, item)| match &item.kind {
            ItemKind::Footage(clip) => Some((*id, clip.clone())),
            _ => None,
        })
        .expect("--clip");
    let next = AtomicU32::new(0);
    let started = Instant::now();
    rayon::ThreadPoolBuilder::new().num_threads(workers).build().expect("pool").broadcast(|_| {
        loop {
            let frame = next.fetch_add(1, Ordering::Relaxed);
            if frame >= frames {
                break;
            }
            std::hint::black_box(footage.frame(item, &clip, Tick::from_seconds_f64(frame as f64 / 30.0)));
        }
    });
    println!("Video allein Worker={workers} FPS={:.1}", frames as f64 / started.elapsed().as_secs_f64());
}

fn frames_check(session: &mut Session, name: &str, folder: &str, compare: bool) {
    let comp = session.active_comp_id().expect("comp");
    let opts = RenderOpts { backend: Compositor::Cpu, ..Default::default() };
    let (mut largest, mut changed, mut total) = (0u8, 0usize, 0usize);
    for frame in [0u32, 7, 31, 90, 151] {
        let mut renderer = Renderer::new(&session.project, session.footage.as_ref(), opts);
        renderer.expr = session.expr.as_deref();
        let bytes = renderer.comp_frame(comp, Tick::from_seconds_f64(frame as f64 / 30.0)).to_rgba8_over([0.0; 3]);
        let file = format!("{folder}/{name}-{frame}.rgba");
        if !compare {
            std::fs::write(file, bytes).expect("write");
            continue;
        }
        let before = std::fs::read(file).expect("read");
        assert_eq!(before.len(), bytes.len());
        total += bytes.len();
        for (old, new) in before.iter().zip(&bytes) {
            let difference = old.abs_diff(*new);
            largest = largest.max(difference);
            changed += (difference > 0) as usize;
        }
    }
    println!("{name} Vergleich: größte Abweichung={largest} geändert={changed} von {total}");
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let clip = args.iter().find_map(|arg| arg.strip_prefix("--clip="));
    let frames = args.iter().find_map(|arg| arg.strip_prefix("--frames=")).and_then(|value| value.parse().ok()).unwrap_or(48);
    let rounds = args.iter().find_map(|arg| arg.strip_prefix("--rounds=")).and_then(|value| value.parse().ok()).unwrap_or(3);
    let kinds: Vec<&str> = args.iter().find_map(|arg| arg.strip_prefix("--kinds=")).unwrap_or("demo,real,heavy").split(',').collect();
    let workers: Vec<usize> =
        args.iter().find_map(|arg| arg.strip_prefix("--workers=")).unwrap_or("4,12,20").split(',').filter_map(|value| value.parse().ok()).collect();
    for kind in kinds {
        let mut session = build(kind, clip, 1920.0, 1080.0);
        if let Some(folder) = args.iter().find_map(|arg| arg.strip_prefix("--dump=")) {
            frames_check(&mut session, kind, folder, false);
            continue;
        }
        if let Some(folder) = args.iter().find_map(|arg| arg.strip_prefix("--compare=")) {
            frames_check(&mut session, kind, folder, true);
            continue;
        }
        if args.iter().any(|arg| arg == "--profile") {
            profile(&mut session, kind, frames);
            continue;
        }
        for &count in &workers {
            if args.iter().any(|arg| arg == "--decode") {
                decode(&mut session, count, frames);
                continue;
            }
            measure(&mut session, kind, count, frames, rounds);
        }
    }
}
