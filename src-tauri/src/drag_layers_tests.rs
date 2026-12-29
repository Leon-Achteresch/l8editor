use super::*;
use l8engine_engine::raster::{WarpOpts, composite_warp};

const SIDE: u64 = 160;
const EDGE_TOLERANCE: u8 = 40;
const MEAN_TOLERANCE: f64 = 0.15;

struct Scene {
    backend: Backend,
}

struct Split {
    meta: Value,
    blobs: Vec<u8>,
}

impl Scene {
    fn new() -> Self {
        let mut scene = Self { backend: Backend::headless(l8engine_host::session()) };
        scene.exec("comp.new", json!({"width":160,"height":90,"duration":4,"frameRate":10}));
        scene.solid(json!({"color":"#203040"}));
        scene
    }

    fn exec(&mut self, command: &str, params: Value) -> Value {
        self.backend.exec(command, params.clone()).unwrap_or_else(|error| panic!("{command} {params}: {error}"))
    }

    fn layer(&mut self, command: &str, params: Value) -> u64 {
        self.exec(command, params)["layer"].as_u64().unwrap()
    }

    fn solid(&mut self, params: Value) -> u64 {
        self.layer("layer.newSolid", params)
    }

    fn card(&mut self, color: &str, x: f64) -> u64 {
        let layer = self.solid(json!({"color":color,"width":40,"height":24}));
        self.exec("prop.set", json!({"layer":layer,"path":"transform/position","value":[x,45,0]}));
        layer
    }

    fn split(&mut self, layers: &[u64]) -> Split {
        let comp = self.backend.session().unwrap().active_comp_id().unwrap().0;
        let packet = split(&mut self.backend, &json!({"comp":comp,"layers":layers,"maxSide":SIDE})).unwrap();
        assert_eq!(u32::from_le_bytes(packet[..4].try_into().unwrap()), MAGIC);
        let length = u32::from_le_bytes(packet[4..8].try_into().unwrap()) as usize;
        Split { meta: serde_json::from_slice(&packet[8..8 + length]).unwrap(), blobs: packet[8 + length..].to_vec() }
    }

    fn supported(&mut self, layers: &[u64]) -> bool {
        !self.split(layers).meta["layers"].as_array().unwrap().is_empty()
    }

    fn assert_matches(&mut self, label: &str, moved: &[u64]) {
        let Split { meta, blobs } = self.split(moved);
        let layers = meta["layers"].as_array().unwrap();
        assert_eq!(layers.len(), moved.len(), "{label}");
        let size = |value: &Value| (value["width"].as_u64().unwrap() as u32, value["height"].as_u64().unwrap() as u32);
        let (width, height) = size(&meta);
        let mut rest = blobs.as_slice();
        let mut take = |(width, height): (u32, u32)| {
            let (bytes, tail) = rest.split_at((width * height * 4) as usize);
            rest = tail;
            Image { width, height, data: bytes.as_chunks::<4>().0.iter().map(|pixel| pixel.map(|value| f32::from(value) / 255.0)).collect() }
        };
        let session = self.backend.session().unwrap();
        let id = session.active_comp_id().unwrap();
        let comp = session.project.comp(id).unwrap();
        let renderer = session.renderer(RenderOpts { scale: f64::from(width) / f64::from(comp.width), ..Default::default() });
        let ctx = renderer.eval_ctx(id, session.time()).unwrap();
        let mut canvas = take((width, height));
        for layer in layers {
            let image = take(size(layer));
            let target = comp.layer(LayerId(layer["id"].as_u64().unwrap())).unwrap();
            let matrix = if layer["placed"] == true {
                Mat3::translate(vec2(-layer["offset"][0].as_f64().unwrap(), -layer["offset"][1].as_f64().unwrap()))
            } else {
                renderer.placement(&ctx, target, &renderer.layer_buf(&ctx, target).unwrap()).matrices[0]
            };
            composite_warp(&mut canvas, &image, &matrix, &WarpOpts { opacity: layer["opacity"].as_f64().unwrap() as f32, ..Default::default() });
        }
        if meta["above"] == true {
            canvas.blend_from(&take((width, height)), BlendMode::Normal, 1.0, 0);
        }
        assert!(rest.is_empty(), "{label}: {} bytes left", rest.len());
        let expected = renderer.comp_frame(id, session.time()).to_rgba8_over(comp.background);
        let differences: Vec<u8> = canvas.to_rgba8_over(comp.background).iter().zip(&expected).map(|(a, b)| a.abs_diff(*b)).collect();
        let mean = differences.iter().map(|&value| f64::from(value)).sum::<f64>() / differences.len() as f64;
        assert!(mean < MEAN_TOLERANCE && differences.iter().all(|&value| value <= EDGE_TOLERANCE), "{label}: mean {mean}, max {:?}", differences.iter().max());
    }
}

#[test]
fn background_layers_and_foreground_add_up_to_the_normal_render() {
    let mut s = Scene::new();
    let low = s.card("#ff0000", 50.3);
    let middle = s.card("#00ff00", 70.0);
    let title = s.layer("layer.newText", json!({"text":"Hallo","size":30,"position":[40,60]}));
    let shape = s.layer("layer.newShape", json!({"kind":"ellipse","size":[50,30],"position":[100,40],"fill":"#ffcc00"}));
    let top = s.card("#0000ff", 90.0);
    s.exec("prop.set", json!({"layer":middle,"path":"transform/rotation","value":33}));
    s.exec("prop.set", json!({"layer":middle,"path":"transform/opacity","value":40}));
    s.exec("prop.set", json!({"layer":title,"path":"transform/scale","value":[140,80,100]}));
    s.exec("prop.set", json!({"layer":top,"path":"transform/opacity","value":60}));
    s.exec("effect.apply", json!({"layers":[shape],"effect":"Gaussian Blur"}));
    s.exec("mask.new", json!({"layer":low,"vertices":[[5,5],[35,5],[35,20]]}));
    let before = s.exec("project.summary", json!({}));
    let undo = s.backend.session().unwrap().history.undo.len();
    for moved in [vec![low], vec![middle], vec![title], vec![shape], vec![top], vec![low, middle], vec![title, shape, top]] {
        s.assert_matches(&format!("{moved:?}"), &moved);
    }
    assert_eq!(s.exec("project.summary", json!({})), before);
    assert_eq!(s.backend.session().unwrap().history.undo.len(), undo);
}

#[test]
fn a_fading_layer_is_dragged_with_its_current_opacity() {
    let mut s = Scene::new();
    let moved = s.card("#ff0000", 70.0);
    s.exec("layer.fade", json!({"layers":[moved],"in":1}));
    s.exec("time.set", json!({"time":0.4}));
    assert!((s.split(&[moved]).meta["layers"][0]["opacity"].as_f64().unwrap() - 0.4).abs() < 1e-6);
    s.assert_matches("fading", &[moved]);
}

#[test]
fn everything_below_the_moved_layer_may_be_complex() {
    let mut s = Scene::new();
    let low = s.card("#ff0000", 50.0);
    s.exec("layer.setBlendMode", json!({"layers":[low],"mode":"Screen"}));
    let look = s.layer("layer.newAdjustment", json!({}));
    s.exec("effect.apply", json!({"layers":[look],"effect":"Gaussian Blur"}));
    let depth = s.card("#00ff00", 80.0);
    s.exec("layer.setSwitch", json!({"layers":[depth],"switch":"threeD","value":true}));
    let moved = s.card("#0000ff", 90.0);
    s.assert_matches("complex background", &[moved]);
    let parent = s.layer("layer.newNull", json!({}));
    s.exec("prop.set", json!({"layer":parent,"path":"transform/rotation","value":20}));
    s.exec("layer.setParent", json!({"layers":[moved],"parent":parent}));
    s.assert_matches("moved child", &[moved]);
}

#[test]
fn motion_blurred_layers_arrive_blurred_and_reach_beyond_the_frame() {
    let mut s = Scene::new();
    let [moved, _] = [s.card("#ff0000", 50.0), s.card("#0000ff", 120.0)];
    for (time, x) in [(0, -60), (1, 60)] {
        s.exec("prop.addKey", json!({"layer":moved,"path":"transform/position","time":time,"value":[x,45,0]}));
    }
    s.exec("prop.set", json!({"layer":moved,"path":"transform/opacity","value":70}));
    s.exec("layer.setSwitch", json!({"layers":[moved],"switch":"motionBlur","value":true}));
    s.exec("comp.setSwitch", json!({"switch":"motionBlur","value":true}));
    s.exec("time.set", json!({"time":0.5}));
    let layer = s.split(&[moved]).meta["layers"][0].clone();
    assert_eq!(layer["placed"], true);
    assert!(layer["offset"][0].as_f64().unwrap() > 20.0 && layer["width"].as_u64().unwrap() > 40);
    s.assert_matches("blurred", &[moved]);
}

#[test]
fn a_large_composition_is_split_at_the_requested_size() {
    let mut s = Scene::new();
    s.exec("comp.new", json!({"width":3840,"height":2160,"duration":1,"frameRate":10}));
    s.solid(json!({"color":"#203040"}));
    let moved = s.solid(json!({"color":"#ff8800","width":1000,"height":700}));
    let meta = s.split(&[moved]).meta;
    assert_eq!((meta["width"].as_u64(), meta["height"].as_u64()), (Some(160), Some(90)));
    s.assert_matches("4K", &[moved]);
}

#[test]
fn unsupported_scenes_return_no_layers() {
    type Change = fn(&mut Scene, [u64; 3]);
    let cases: [(&str, Change); 18] = [
        ("blend mode", |s, [_, moved, _]| drop(s.exec("layer.setBlendMode", json!({"layers":[moved],"mode":"Multiply"})))),
        ("blend mode above", |s, [_, _, top]| drop(s.exec("layer.setBlendMode", json!({"layers":[top],"mode":"Multiply"})))),
        ("adjustment above", |s, _| drop(s.exec("layer.newAdjustment", json!({})))),
        ("own matte", |s, [low, moved, _]| drop(s.exec("layer.setTrackMatte", json!({"layers":[moved],"matte":low})))),
        ("used as matte", |s, [low, moved, _]| drop(s.exec("layer.setTrackMatte", json!({"layers":[low],"matte":moved})))),
        ("three dimensions", |s, [_, moved, _]| drop(s.exec("layer.setSwitch", json!({"layers":[moved],"switch":"threeD","value":true})))),
        ("three dimensions above", |s, [_, _, top]| drop(s.exec("layer.setSwitch", json!({"layers":[top],"switch":"threeD","value":true})))),
        ("child", |s, [low, moved, _]| drop(s.exec("layer.setParent", json!({"layers":[low],"parent":moved})))),
        ("expression", |s, [low, ..]| drop(s.exec("prop.setExpression", json!({"layer":low,"path":"transform/rotation","expression":"time"})))),
        ("linear blending", |s, _| drop(s.exec("file.projectSettings", json!({"blendLinear":true})))),
        ("converted output", |s, _| drop(s.exec("file.projectSettings", json!({"workingSpace":"rec2020"})))),
        ("linear working space", |s, _| drop(s.exec("file.projectSettings", json!({"workingSpace":"srgb","linearize":true})))),
        ("preserve transparency above", |s, [_, _, top]| drop(s.exec("layer.setSwitch", json!({"layers":[top],"switch":"preserveTransparency","value":true})))),
        ("layer style", |s, [_, moved, _]| drop(s.exec("layer.style.add", json!({"layers":[moved],"style":"dropShadow"})))),
        ("wireframe", |s, [_, moved, _]| drop(s.exec("layer.quality", json!({"layers":[moved],"quality":"wireframe"})))),
        ("running transition", |s, [_, moved, _]| drop(s.exec("transition.apply", json!({"layers":[moved],"edge":"start","kind":"wipe","duration":1})))),
        ("hidden", |s, [_, moved, _]| drop(s.exec("layer.setSwitch", json!({"layers":[moved],"switch":"video","value":false})))),
        ("effect reads the moved layer", |s, [low, moved, _]| {
            s.exec("effect.apply", json!({"layers":[low],"effect":"ec.channel.setmatte"}));
            let session = s.backend.session().unwrap();
            let comp = session.project.comp(session.active_comp_id().unwrap()).unwrap();
            let effect = comp.layer(LayerId(low)).unwrap().effects().unwrap().groups().next().unwrap().uid;
            s.exec("prop.set", json!({"layer":low,"path":format!("effects/@{effect}/takeMatteFromLayer"),"value":moved}));
        }),
    ];
    for (label, change) in cases {
        let mut s = Scene::new();
        let layers = [s.card("#ff0000", 50.0), s.card("#00ff00", 70.0), s.card("#0000ff", 90.0)];
        assert!(s.supported(&[layers[1]]), "{label}: before");
        change(&mut s, layers);
        assert!(!s.supported(&[layers[1]]), "{label}");
    }
}

#[test]
fn interrupted_selections_and_cameras_are_not_split() {
    let mut s = Scene::new();
    let [low, _, top] = [s.card("#ff0000", 50.0), s.card("#00ff00", 70.0), s.card("#0000ff", 90.0)];
    assert!(!s.supported(&[low, top]));
    let camera = s.layer("layer.newCamera", json!({"type":"oneNode"}));
    assert!(s.supported(&[top]));
    assert!(!s.supported(&[top, camera]));
}

#[test]
fn rejects_invalid_parameters() {
    let mut s = Scene::new();
    let layer = s.card("#ff0000", 50.0);
    let comp = s.backend.session().unwrap().active_comp_id().unwrap().0;
    let valid = json!({"comp":comp,"layers":[layer],"maxSide":SIDE});
    assert!(split(&mut s.backend, &valid).is_ok());
    for (field, value) in [
        ("comp", json!(comp + 99)),
        ("layers", json!([])),
        ("layers", json!([1.5])),
        ("layers", json!((0..65).collect::<Vec<_>>())),
        ("maxSide", json!(0)),
        ("maxSide", json!(1921)),
    ] {
        let mut invalid = valid.clone();
        invalid[field] = value;
        assert!(split(&mut s.backend, &invalid).is_err(), "{field}");
    }
}
