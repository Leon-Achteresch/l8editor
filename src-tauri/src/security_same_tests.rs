use crate::collab::tests::room;
use crate::l8engine::Engine;
use crate::preview::{PreviewRequest, PreviewSource};
use l8engine_automation::Backend;
use l8engine_engine::keyframe::Value as Amount;
use l8engine_engine::project::{LayerId, Node, PropGroup};
use l8engine_engine::time::Tick;
use serde_json::{Value, json};
use std::hash::{Hash, Hasher};
use std::time::{Duration, Instant};

const GENEROUS: Duration = Duration::from_secs(120);
const HASTY: [Duration; 3] = [Duration::ZERO, Duration::from_millis(3), Duration::from_millis(30)];
const PREVIEW_SIDE: u32 = 640;
const DRAGGED: usize = 2;
const EFFECT_PARTS: usize = 3;

type Views = Vec<(&'static str, Vec<u8>)>;

fn start() -> Engine {
    room::share();
    Engine::start().unwrap()
}

fn must(engine: &Engine, command: &str, params: Value) -> Value {
    engine.call(command.into(), params).unwrap_or_else(|error| panic!("{command}: {error}"))
}

fn hash(value: &impl Hash) -> u64 {
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    value.hash(&mut hasher);
    hasher.finish()
}

fn frame(engine: &Engine, seconds: f64, side: u32) -> (u32, u32, Vec<u8>) {
    engine
        .with(move |backend| {
            let session = backend.session().unwrap();
            let comp = session.active_comp_id().unwrap();
            session.render_rgba8(comp, Tick::from_seconds_f64(seconds), side).unwrap()
        })
        .unwrap()
        .recv()
        .unwrap()
}

fn outlines(engine: &Engine) -> String {
    engine.with(|backend| crate::viewer::layers(backend).map(|value| value.to_string()).unwrap_or_default()).unwrap().recv().unwrap()
}

fn limit_previews(engine: &Engine, limit: Option<Duration>) {
    engine.with(move |backend| backend.session().unwrap().preview_limit = limit).unwrap().recv().unwrap();
}

fn forget_pictures(engine: &Engine) {
    engine.with(|backend| backend.session().unwrap().layer_cache.clear()).unwrap().recv().unwrap();
}

fn give_up(engine: &Engine, seconds: f64, side: u32) {
    for limit in HASTY {
        limit_previews(engine, Some(limit));
        engine
            .with(move |backend| {
                let session = backend.session().unwrap();
                let _ = session.render_rgba8(session.active_comp_id().unwrap(), Tick::from_seconds_f64(seconds), side);
                (preview(backend, seconds), dragged(backend, seconds), thumbnail(backend, seconds))
            })
            .unwrap()
            .recv()
            .unwrap();
    }
}

fn preview(backend: &mut Backend, seconds: f64) -> Vec<u8> {
    let session = backend.session().unwrap();
    let comp = session.active_comp_id().unwrap().0;
    let request = PreviewRequest { id: "same".into(), comp, frames: vec![0], frame_rate: 25.0, max_side: PREVIEW_SIDE, first_frame: None };
    PreviewSource::capture(session, &request).unwrap().render(Tick::from_seconds_f64(seconds))
}

fn dragged(backend: &mut Backend, seconds: f64) -> Vec<Vec<u8>> {
    backend.exec("time.set", json!({"time":seconds})).unwrap();
    let session = backend.session().unwrap();
    let (comp, time) = (session.active_comp_id().unwrap(), session.time());
    let shown = session.project.comp(comp).unwrap();
    let layers: Vec<u64> = shown.layers.iter().filter(|layer| layer.has_video() && shown.shows(layer, time)).map(|layer| layer.id.0).take(DRAGGED).collect();
    layers.iter().map(|layer| crate::drag_layers::split(backend, &json!({"comp":comp.0,"layers":[layer],"maxSide":PREVIEW_SIDE})).unwrap()).collect()
}

fn thumbnail(backend: &mut Backend, seconds: f64) -> Vec<u8> {
    let session = backend.session().unwrap();
    let job = session.thumbnail_job(session.active_comp_id().unwrap(), Tick::from_seconds_f64(seconds), 160).unwrap();
    job().map(|(_, _, pixels)| pixels).unwrap_or_default()
}

fn exported(engine: &Engine, seconds: f64) -> Vec<u8> {
    let folder = tempfile::tempdir().unwrap();
    let output = folder.path().join("same.png");
    let span = json!({"timeSpan":"custom","start":seconds,"end":seconds + 0.01});
    must(engine, "renderQueue.export", json!({"settings":span,"outputs":[{"format":"png","output":output.to_string_lossy(),"audio":"off"}],"wait":true}));
    must(engine, "edit.undo", json!({}));
    let mut files: Vec<_> = std::fs::read_dir(folder.path()).unwrap().map(|entry| entry.unwrap().path()).collect();
    files.sort();
    image::open(files.first().expect("a picture was written")).unwrap().to_rgba8().into_raw()
}

fn views(engine: &Engine, seconds: f64) -> Views {
    let (previewed, moved, small) =
        engine.with(move |backend| (preview(backend, seconds), dragged(backend, seconds), thumbnail(backend, seconds))).unwrap().recv().unwrap();
    vec![
        ("outlines", outlines(engine).into_bytes()),
        ("preview", previewed),
        ("dragging", moved.concat()),
        ("thumbnail", small),
        ("export", exported(engine, seconds)),
    ]
}

fn show(engine: &Engine, name: &str, seconds: f64, side: u32) -> (u32, u32, Vec<u8>) {
    let begun = Instant::now();
    give_up(engine, seconds, side);
    limit_previews(engine, None);
    let picture = frame(engine, seconds, side);
    let free = views(engine, seconds);
    let hashes: Vec<String> = free.iter().map(|(view, bytes)| format!("{view} {:016x}", hash(bytes))).collect();
    println!("SAME {name} {:016x} {} | {} ms", hash(&picture.2), hashes.join(" "), begun.elapsed().as_millis());
    forget_pictures(engine);
    limit_previews(engine, Some(GENEROUS));
    assert!(frame(engine, seconds, side) == picture, "{name} looks different in a session");
    for ((view, limited), (_, free)) in views(engine, seconds).iter().zip(&free) {
        assert!(limited == free || *view == "thumbnail" && limited.is_empty(), "{name}: {view} looks different in a session");
    }
    limit_previews(engine, None);
    picture
}

fn props(engine: &Engine, layer: u64, name: &'static str) -> Vec<u64> {
    fn find(group: &PropGroup, name: &str, found: &mut Vec<u64>) {
        for node in &group.children {
            match node {
                Node::Prop(property) if property.match_id.ends_with(name) => found.push(property.uid),
                Node::Group(group) => find(group, name, found),
                _ => {}
            }
        }
    }
    engine
        .with(move |backend| {
            let session = backend.session().unwrap();
            let layer = session.project.comps().find_map(|(_, comp)| comp.layer(LayerId(layer))).unwrap();
            let mut found = vec![];
            find(&layer.props, name, &mut found);
            found
        })
        .unwrap()
        .recv()
        .unwrap()
}

fn comp(engine: &Engine, width: u32, height: u32) -> Value {
    must(engine, "comp.new", json!({"width":width,"height":height,"duration":4,"frameRate":25,"background":"#000000"}))["comp"].clone()
}

#[test]
fn same_templates_look_as_before() {
    let engine = start();
    let list = must(&engine, "templates.list", json!({}));
    let ids: Vec<String> =
        list.as_array().unwrap().iter().map(|template| template["id"].as_str().unwrap().to_string()).filter(|id| !id.starts_with("user/")).collect();
    for id in ids {
        must(&engine, "templates.create", json!({"id":id}));
        for time in [0.0, 1.3] {
            show(&engine, &format!("template {id} {time}"), time, 480);
        }
    }
}

#[test]
fn same_a_large_nested_composition_stays_sharp() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("raster.png");
    let side = 6000;
    image::RgbaImage::from_fn(side, side, |x, y| if (x + y) % 2 == 0 { image::Rgba([255, 255, 255, 255]) } else { image::Rgba([0, 0, 0, 255]) })
        .save(&path)
        .unwrap();
    for nested in [false, true] {
        let engine = start();
        let inner = comp(&engine, side, side);
        must(&engine, "file.import", json!({"paths":[path.to_string_lossy()],"addToComp":false}));
        let picture = engine
            .with(|backend| backend.session().unwrap().project.items.iter().find(|(_, item)| item.name.contains("raster")).map(|(id, _)| id.0))
            .unwrap()
            .recv()
            .unwrap()
            .unwrap();
        must(&engine, "layer.addItem", json!({"comp":inner,"item":picture}));
        let outer = comp(&engine, 1920, 1080);
        must(&engine, "comp.open", json!({"comp":outer}));
        must(&engine, "layer.addItem", json!({"comp":outer,"item":if nested { inner.clone() } else { json!(picture) }}));
        let (_, _, pixels) = show(&engine, &format!("raster 6000 nested {nested}"), 0.0, 0);
        let grey = pixels.chunks_exact(4).filter(|pixel| (20..=235).contains(&pixel[0])).count() * 100 / (pixels.len() / 4);
        assert_eq!(grey, 0, "nested {nested}: percent of the pixels that are blurred");
    }
}

#[test]
fn same_a_grid_of_dots_keeps_every_row() {
    for (across, down) in [(50, 50), (190, 190), (300, 200)] {
        let engine = start();
        comp(&engine, 1920, 1080);
        let layer =
            must(&engine, "layer.newShape", json!({"kind":"rect","size":[2, 2],"position":[5, 5],"fill":"#ffffff","strokeWidth":0}))["layer"].as_u64().unwrap();
        must(&engine, "layer.addShapeItem", json!({"layer":layer,"kind":"repeater"}));
        must(&engine, "layer.addShapeItem", json!({"layer":layer,"kind":"repeater"}));
        let copies = props(&engine, layer, "copies");
        assert_eq!(copies.len(), 2);
        let order = engine
            .with(move |backend| {
                let session = backend.session().unwrap();
                let layer = session.project.comps().find_map(|(_, comp)| comp.layer(LayerId(layer))).unwrap();
                let contents = layer.props.sub("contents").unwrap();
                contents
                    .groups()
                    .filter(|group| group.match_id.contains("repeater") || group.name.contains("Repeater"))
                    .map(|group| {
                        let transform = group.sub("transform").unwrap();
                        (group.get("copies").unwrap().uid, transform.get("position").unwrap().uid)
                    })
                    .collect::<Vec<_>>()
            })
            .unwrap()
            .recv()
            .unwrap();
        for ((copies, position), (count, step)) in order.into_iter().zip([(across, [5.0, 0.0]), (down, [0.0, 5.0])]) {
            must(&engine, "prop.set", json!({"layer":layer,"prop":copies,"value":count}));
            must(&engine, "prop.set", json!({"layer":layer,"prop":position,"value":step}));
        }
        let (width, _, pixels) = show(&engine, &format!("dots {across}x{down}"), 0.0, 0);
        let lit: Vec<usize> =
            pixels.chunks_exact(4 * width as usize).enumerate().filter(|(_, row)| row.chunks_exact(4).any(|pixel| pixel[0] > 100)).map(|(y, _)| y).collect();
        let rows = lit.windows(2).filter(|pair| pair[1] > pair[0] + 1).count() + usize::from(!lit.is_empty());
        assert_eq!(rows, down, "{across} times {down} dots");
    }
}

fn numbers(engine: &Engine, layer: u64, group: &'static str) -> Vec<(u64, f64)> {
    fn find(group: &PropGroup, found: &mut Vec<(u64, f64)>) {
        for node in &group.children {
            match node {
                Node::Prop(property) => found.extend(match property.value {
                    Amount::Scalar(amount) => Some((property.uid, amount)),
                    _ => None,
                }),
                Node::Group(group) => find(group, found),
            }
        }
    }
    engine
        .with(move |backend| {
            let session = backend.session().unwrap();
            let layer = session.project.comps().find_map(|(_, comp)| comp.layer(LayerId(layer))).unwrap();
            let mut found = vec![];
            find(layer.props.sub(group).unwrap(), &mut found);
            found
        })
        .unwrap()
        .recv()
        .unwrap()
}

fn compare(engine: &Engine, name: &str) {
    limit_previews(engine, None);
    let picture = frame(engine, 0.5, 0);
    println!("SAME {name} {:016x}", hash(&picture.2));
    forget_pictures(engine);
    limit_previews(engine, Some(GENEROUS));
    assert!(frame(engine, 0.5, 0) == picture, "{name} looks different in a session");
    limit_previews(engine, None);
}

fn effects_look_the_same(part: usize) {
    let engine = start();
    comp(&engine, 240, 136);
    must(&engine, "layer.newSolid", json!({"color":"#305080"}));
    let text = must(&engine, "layer.newText", json!({"text":"Hallo\nWelt"}))["layer"].as_u64().unwrap();
    let list = must(&engine, "effect.list", json!({}));
    let list = list.as_array().or_else(|| list["effects"].as_array()).unwrap().clone();
    assert!(list.len() > 300);
    for effect in list.iter().skip(part).step_by(EFFECT_PARTS) {
        let id = effect["id"].as_str().unwrap();
        if engine.call("effect.apply".into(), json!({"layers":[text],"effect":id})).is_err() {
            println!("SAME effect {id} does not apply");
            continue;
        }
        compare(&engine, &format!("effect {id}"));
        for (property, amount) in numbers(&engine, text, "effects") {
            let _ = engine.call("prop.set".into(), json!({"layer":text,"prop":property,"value":amount * 1.5 + 2.0}));
        }
        compare(&engine, &format!("effect {id} turned up"));
        must(&engine, "effect.removeAll", json!({"layers":[text]}));
    }
}

#[test]
fn same_effects_first_part() {
    effects_look_the_same(0);
}

#[test]
fn same_effects_second_part() {
    effects_look_the_same(1);
}

#[test]
fn same_effects_third_part() {
    effects_look_the_same(2);
}

#[test]
fn same_shapes_and_texts_with_everything_on_them() {
    for kind in ["rect", "ellipse", "star", "polygon"] {
        let engine = start();
        comp(&engine, 480, 270);
        let shape = must(&engine, "layer.newShape", json!({"kind":kind,"fill":"#b8f03c","stroke":"#ffffff","strokeWidth":3}))["layer"].as_u64().unwrap();
        for operator in ["trim", "repeater", "round", "offset", "pucker", "twist", "zigzag", "wiggle", "wiggler", "merge", "gfill", "gstroke"] {
            must(&engine, "layer.addShapeItem", json!({"layer":shape,"kind":operator}));
            compare(&engine, &format!("{kind} with {operator}"));
        }
        for command in ["shape.dashes.add", "shape.stroke.wave", "shape.stroke.taper"] {
            must(&engine, command, json!({"layer":shape}));
            compare(&engine, &format!("{kind} with {command}"));
        }
        must(&engine, "layer.addMask", json!({"layer":shape}));
        for style in ["dropShadow", "innerShadow", "outerGlow", "innerGlow", "bevelEmboss", "satin", "stroke"] {
            must(&engine, &format!("layer.style.{style}"), json!({"layers":[shape]}));
        }
        compare(&engine, &format!("{kind} with styles"));
    }
    let engine = start();
    comp(&engine, 480, 270);
    let text = must(&engine, "layer.newText", json!({"text":"Hallo Welt"}))["layer"].as_u64().unwrap();
    let animated = json!(["position", "scale", "rotation", "tracking", "blur", "strokeWidth", "lineSpacing", "characterOffset"]);
    must(&engine, "layer.addTextAnimator", json!({"layer":text,"properties":animated}));
    compare(&engine, "animated text");
    for (property, amount) in numbers(&engine, text, "text") {
        let _ = engine.call("prop.set".into(), json!({"layer":text,"prop":property,"value":amount * 1.5 + 2.0}));
    }
    compare(&engine, "animated text turned up");
    must(&engine, "scene3d.make3d", json!({"layers":[text]}));
    must(&engine, "layer.new3dPrimitive", json!({"kind":"cube"}));
    must(&engine, "layer.newCamera", json!({}));
    must(&engine, "layer.newLight", json!({}));
    compare(&engine, "a 3d scene");
}

#[test]
fn same_what_a_session_cannot_afford_is_missing_instead_of_simplified() {
    let engine = start();
    comp(&engine, 320, 180);
    let line = json!({"kind":"rect","size":[40000, 2],"stroke":"#ffffff","strokeWidth":1});
    let layer = must(&engine, "layer.newShape", line)["layer"].as_u64().unwrap();
    must(&engine, "shape.dashes.add", json!({"layer":layer}));
    for length in ["dash", "gap"].into_iter().flat_map(|name| props(&engine, layer, name)) {
        must(&engine, "prop.set", json!({"layer":layer,"prop":length,"value":0.5}));
    }
    let whole = frame(&engine, 0.0, 0);
    println!("SAME line of 80000 dashes {:016x}", hash(&whole.2));
    forget_pictures(&engine);
    limit_previews(&engine, Some(GENEROUS));
    let (drawn, previewed, small) = engine
        .with(|backend| {
            let session = backend.session().unwrap();
            let drawn = session.render_rgba8(session.active_comp_id().unwrap(), Tick::ZERO, 0).map_err(|error| error.to_string());
            (drawn, preview(backend, 0.0), thumbnail(backend, 0.0))
        })
        .unwrap()
        .recv()
        .unwrap();
    assert_eq!((drawn.unwrap_err().contains("takes too long"), previewed.len(), small.len()), (true, 0, 0));
    limit_previews(&engine, None);
    assert!(frame(&engine, 0.0, 0) == whole);
}

#[test]
fn same_large_pictures_and_texts() {
    let engine = start();
    comp(&engine, 1920, 1080);
    let wide = must(&engine, "layer.newSolid", json!({"color":"#4080ff","width":6000,"height":6000}))["layer"].clone();
    must(&engine, "effect.apply", json!({"effect":"ec.noise.fractal","layers":[wide]}));
    show(&engine, "fractal noise on a solid of 6000", 0.5, 0);
    let engine = start();
    comp(&engine, 1920, 1080);
    let text = must(&engine, "layer.newText", json!({"text":"Groß\nund\nweit"}))["layer"].clone();
    must(&engine, "prop.set", json!({"layer":text,"path":"transform/scale","value":[1500, 1500]}));
    show(&engine, "text at 1500 percent", 0.0, 0);
    must(&engine, "layer.setSwitch", json!({"layers":[text],"switch":"threeD","value":true}));
    show(&engine, "text at 1500 percent 3d", 0.0, 0);
    let engine = start();
    comp(&engine, 1920, 1080);
    let shape =
        must(&engine, "layer.newShape", json!({"kind":"ellipse","size":[9000, 9000],"fill":"#ff8000","stroke":"#ffffff","strokeWidth":40}))["layer"].clone();
    show(&engine, "ellipse of 9000", 0.0, 0);
    must(&engine, "effect.apply", json!({"effect":"ec.blur.gaussian","layers":[shape]}));
    show(&engine, "ellipse of 9000 blurred", 0.0, 0);
}
