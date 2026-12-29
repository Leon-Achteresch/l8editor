use super::*;
use crate::preview::{PreviewRequest, PreviewSource};
use l8engine_automation::Backend;
use rayon::prelude::*;
use serde_json::{Value as Json, json};

const FRAMES: u32 = 40;
const RATE: f64 = 10.0;
const NONE: [std::ops::Range<u32>; 0] = [];

struct Preview {
    backend: Backend,
    frames: HashMap<u64, Vec<u8>>,
}

impl Preview {
    fn new() -> Self {
        let mut preview = Self { backend: Backend::headless(l8engine_host::session()), frames: HashMap::new() };
        preview.exec("comp.new", json!({"width":64,"height":36,"duration":4,"frameRate":RATE}));
        preview
    }

    fn exec(&mut self, command: &str, params: Json) -> Json {
        self.backend.exec(command, params.clone()).unwrap_or_else(|error| panic!("{command} {params}: {error}"))
    }

    fn layer(&mut self, command: &str, params: Json) -> u64 {
        self.exec(command, params)["layer"].as_u64().unwrap()
    }

    fn solid(&mut self, color: &str) -> u64 {
        self.layer("layer.newSolid", json!({"color":color}))
    }

    fn rect(&mut self, color: &str, position: [f64; 2]) -> u64 {
        self.layer("layer.newShape", json!({"kind":"rect","size":[12,12],"position":position,"fill":color}))
    }

    fn span(&mut self, layer: u64, from: f64, to: f64) {
        self.exec("layer.timing", json!({"layers":[layer],"in":from,"out":to}));
    }

    fn mover(&mut self, color: &str, from: f64, to: f64) -> u64 {
        let layer = self.rect(color, [10.0, 18.0]);
        self.exec("prop.addKey", json!({"layer":layer,"path":"transform/position","time":from,"value":[10,18,0]}));
        self.exec("prop.addKey", json!({"layer":layer,"path":"transform/position","time":to,"value":[50,18,0]}));
        self.span(layer, from, to);
        layer
    }

    fn effect(&mut self, layer: u64, name: &str) -> String {
        self.exec("effect.apply", json!({"layers":[layer],"effect":name}));
        let session = self.backend.session().unwrap();
        let comp = session.project.comp(session.active_comp_id().unwrap()).unwrap();
        let group = comp.layer(LayerId(layer)).unwrap().effects().unwrap().groups().last().unwrap();
        format!("effects/@{}", group.uid)
    }

    fn comp(&mut self) -> u64 {
        self.backend.session().unwrap().active_comp_id().unwrap().0
    }

    fn update(&mut self, label: &str) -> Vec<u32> {
        let request = PreviewRequest { id: "test".into(), comp: self.comp(), frames: (0..FRAMES).collect(), frame_rate: RATE, max_side: 64, first_frame: None };
        let source = PreviewSource::capture(self.backend.session().unwrap(), &request).unwrap();
        let keys = source.keys().unwrap();
        let time = |frame: u32| Tick::from_seconds_f64(frame as f64 / RATE);
        let fresh: Vec<_> = (0..FRAMES).into_par_iter().map(|frame| source.render(time(frame))).collect();
        let mut rendered = vec![];
        for (frame, pixels) in fresh.into_iter().enumerate() {
            let key = keys.at(time(frame as u32));
            match self.frames.get(&key) {
                Some(cached) => assert!(*cached == pixels, "{label}: frame {frame} would show outdated pixels"),
                None => {
                    self.frames.insert(key, pixels);
                    rendered.push(frame as u32);
                }
            }
        }
        rendered
    }

    fn edit(&mut self, command: &str, params: Json, needed: &[std::ops::Range<u32>]) {
        let label = format!("{command} {params}");
        self.exec(command, params);
        self.within(&label, needed);
    }

    fn within(&mut self, label: &str, needed: &[std::ops::Range<u32>]) {
        let rendered = self.update(label);
        let extra: Vec<_> = rendered.iter().filter(|frame| !needed.iter().any(|range| range.contains(frame))).collect();
        assert!(extra.is_empty(), "{label}: rendered {extra:?} again without need");
    }

    fn undo_steps(&mut self) -> usize {
        self.backend.session().unwrap().history.undo.len()
    }

    fn undo(&mut self) {
        self.edit("edit.undo", json!({}), &NONE);
    }
}

fn all() -> [std::ops::Range<u32>; 1] {
    [0..FRAMES]
}

#[test]
fn timing_edits_render_only_the_touched_range() {
    let mut p = Preview::new();
    p.solid("#203040");
    let mover = p.mover("#ff0000", 1.0, 2.0);
    let blurred = p.mover("#00ff00", 2.5, 3.5);
    p.effect(blurred, "Gaussian Blur");
    p.update("start");
    p.edit("layer.timing", json!({"layers":[mover],"in":1,"out":3}), &[20..30]);
    p.edit("layer.timing", json!({"layers":[mover],"in":1.5,"out":2}), &NONE);
    p.edit("layer.timing", json!({"layers":[blurred],"in":2.5,"out":3}), &NONE);
    p.edit("layer.timing", json!({"layers":[mover],"delta":0.5}), &[15..30]);
    p.undo();
    p.edit("layer.timing", json!({"layers":[mover],"start":-0.5}), &[0..30]);
    p.undo();
    p.edit("layer.timeStretch", json!({"layers":[mover],"percent":200}), &[0..40]);
    p.undo();
    p.exec("time.set", json!({"time":1.7}));
    p.edit("edit.splitLayer", json!({"layers":[mover]}), &[15..20]);
}

#[test]
fn moving_a_still_layer_in_time_needs_no_rendering() {
    let mut p = Preview::new();
    p.solid("#203040");
    let title = p.layer("layer.newText", json!({"text":"Hi","size":20,"position":[10,25]}));
    p.span(title, 1.0, 2.0);
    let badge = p.rect("#ffcc00", [40.0, 18.0]);
    p.span(badge, 3.0, 3.5);
    assert_eq!(p.update("start"), [0, 10, 30]);
    p.edit("layer.timing", json!({"layers":[title],"delta":0.7}), &NONE);
    p.edit("layer.timing", json!({"layers":[badge],"in":0.5,"out":1}), &NONE);
}

#[test]
fn transform_and_keyframe_edits() {
    let mut p = Preview::new();
    p.solid("#203040");
    let layer = p.mover("#ff0000", 1.0, 2.0);
    p.update("start");
    let touched = [10..20];
    for (path, value) in [
        ("transform/opacity", json!(50)),
        ("transform/rotation", json!(30)),
        ("transform/scale", json!([150, 80, 100])),
        ("transform/anchor", json!([4, 4, 0])),
    ] {
        p.edit("prop.set", json!({"layer":layer,"path":path,"value":value}), &touched);
        p.undo();
    }
    p.edit("prop.addKey", json!({"layer":layer,"path":"transform/position","time":1.5,"value":[30,5,0]}), &touched);
    p.edit("prop.addKey", json!({"layer":layer,"path":"transform/opacity","time":1.2,"value":0}), &touched);
    p.edit("prop.addKey", json!({"layer":layer,"path":"transform/opacity","time":1.8,"value":100}), &touched);
    p.edit("keys.set", json!({"layer":layer,"path":"transform/position","time":1.5,"value":[30,30,0]}), &touched);
    p.edit("prop.toggleAnimation", json!({"layer":layer,"path":"transform/position"}), &touched);
    p.undo();
    p.edit("layer.setBlendMode", json!({"layers":[layer],"mode":"Screen"}), &touched);
    p.edit("layer.autoOrient", json!({"layers":[layer],"mode":"alongPath"}), &touched);
    p.edit("layer.quality", json!({"layers":[layer],"quality":"wireframe"}), &touched);
}

#[test]
fn stacking_visibility_and_solo() {
    let mut p = Preview::new();
    let base = p.solid("#203040");
    let first = p.mover("#ff0000", 1.0, 3.0);
    let second = p.mover("#00ff00", 2.0, 4.0);
    p.update("start");
    p.edit("layer.arrange", json!({"layers":[second],"to":"backward"}), &[20..30]);
    p.edit("layer.setSwitch", json!({"layers":[first],"switch":"video","value":false}), &[10..30]);
    p.undo();
    p.edit("layer.setSwitch", json!({"layers":[first],"switch":"solo","value":true}), &all());
    p.edit("prop.set", json!({"layer":second,"path":"transform/opacity","value":20}), &NONE);
    p.edit("layer.setSwitch", json!({"layers":[first],"switch":"solo","value":false}), &[20..40]);
    p.edit("layer.setSwitch", json!({"layers":[first],"switch":"guide","value":true}), &[10..30]);
    p.edit("layer.setSwitch", json!({"layers":[first],"switch":"guide","value":false}), &NONE);
    p.edit("edit.duplicate", json!({"layers":[first]}), &[10..30]);
    p.edit("edit.clear", json!({"layers":[base]}), &all());
}

#[test]
fn track_mattes_follow_their_source() {
    let mut p = Preview::new();
    p.solid("#203040");
    let fill = p.solid("#ff8800");
    let matte = p.rect("#ffffff", [30.0, 18.0]);
    p.span(matte, 1.0, 2.0);
    for kind in ["alpha", "alphaInverted", "luma", "lumaInverted"] {
        p.edit("layer.setTrackMatte", json!({"layers":[fill],"matte":matte,"kind":kind}), &all());
    }
    p.edit("layer.setSwitch", json!({"layers":[matte],"switch":"video","value":false}), &all());
    p.edit("layer.timing", json!({"layers":[matte],"in":1,"out":3}), &NONE);
    p.edit("prop.set", json!({"layer":matte,"path":"transform/position","value":[10,10,0]}), &all());
    p.edit("prop.addKey", json!({"layer":matte,"path":"transform/position","time":1.5,"value":[10,10,0]}), &all());
    p.edit("prop.addKey", json!({"layer":matte,"path":"transform/position","time":2.5,"value":[50,10,0]}), &all());
    p.edit("layer.setTrackMatte", json!({"layers":[fill],"matte":null}), &all());
}

#[test]
fn a_still_title_with_a_trimmed_still_matte_disappears_with_it() {
    let mut p = Preview::new();
    p.solid("#203040");
    let title = p.layer("layer.newText", json!({"text":"HHH","size":30,"position":[2,30]}));
    let matte = p.solid("#ffffff");
    p.exec("layer.setTrackMatte", json!({"layers":[title],"matte":matte}));
    p.exec("layer.setSwitch", json!({"layers":[matte],"switch":"video","value":false}));
    p.span(matte, 1.0, 2.0);
    assert_eq!(p.update("trimmed matte"), [0, 10]);
}

#[test]
fn parents_pass_their_changes_on() {
    let mut p = Preview::new();
    p.solid("#203040");
    let child = p.rect("#ff0000", [20.0, 18.0]);
    p.span(child, 1.0, 2.0);
    let parent = p.layer("layer.newNull", json!({}));
    let root = p.layer("layer.newNull", json!({}));
    p.exec("layer.setParent", json!({"layers":[parent],"parent":root}));
    p.update("start");
    p.edit("layer.setParent", json!({"layers":[child],"parent":parent}), &[10..20]);
    p.edit("prop.set", json!({"layer":parent,"path":"transform/position","value":[40,20,0]}), &[10..20]);
    p.edit("prop.set", json!({"layer":root,"path":"transform/rotation","value":15}), &[10..20]);
    p.edit("layer.timing", json!({"layers":[parent],"in":0,"out":1.5}), &NONE);
    p.edit("layer.setSwitch", json!({"layers":[root],"switch":"video","value":false}), &NONE);
    p.edit("prop.addKey", json!({"layer":root,"path":"transform/rotation","time":1.2,"value":0}), &[10..20]);
    p.edit("prop.addKey", json!({"layer":root,"path":"transform/rotation","time":1.8,"value":90}), &[10..20]);
    p.edit("layer.setSwitch", json!({"layers":[child],"switch":"motionBlur","value":true}), &[10..20]);
}

#[test]
fn adjustments_with_and_without_time_effects() {
    let mut p = Preview::new();
    p.solid("#203040");
    let mover = p.mover("#ff0000", 0.0, 4.0);
    let clip = p.mover("#0000ff", 0.0, 1.0);
    p.update("without adjustment");
    let look = p.layer("layer.newAdjustment", json!({}));
    p.span(look, 1.0, 3.0);
    p.update("start");
    for name in ["Gaussian Blur", "Noise", "Echo", "Posterize Time", "CC Force Motion Blur"] {
        p.effect(look, name);
        p.within(name, &[10..30]);
        p.edit("prop.set", json!({"layer":clip,"path":"transform/opacity","value":60}), &[0..10]);
        p.undo();
        p.edit("layer.timing", json!({"layers":[look],"in":1,"out":2}), &NONE);
        p.undo();
    }
    p.edit("prop.set", json!({"layer":mover,"path":"transform/scale","value":[200,200,100]}), &all());
    p.edit("mask.new", json!({"layer":look,"vertices":[[0,0],[32,0],[32,36],[0,36]]}), &[10..30]);
}

#[test]
fn time_effects_read_their_own_layer() {
    let mut p = Preview::new();
    p.solid("#203040");
    let mover = p.mover("#ff0000", 1.0, 3.0);
    p.effect(mover, "Echo");
    p.effect(mover, "Transform");
    p.update("start");
    p.edit("prop.addKey", json!({"layer":mover,"path":"transform/position","time":1.1,"value":[60,0,0]}), &[10..30]);
    p.edit("layer.timing", json!({"layers":[mover],"in":2,"out":3}), &NONE);
}

#[test]
fn precomps_change_with_their_contents_only() {
    let mut p = Preview::new();
    p.solid("#203040");
    let mover = p.mover("#ff0000", 0.0, 4.0);
    let still = p.rect("#00ff00", [30.0, 10.0]);
    let made = p.exec("layer.precompose", json!({"layers":[mover, still],"name":"Inner"}));
    let (inner, layer) = (made["comp"].as_u64().unwrap(), made["layer"].as_u64().unwrap());
    p.span(layer, 1.0, 3.0);
    let outer = p.comp();
    p.update("start");
    let touched = [10..30];
    p.edit("prop.set", json!({"comp":inner,"layer":mover,"path":"transform/opacity","value":40}), &touched);
    p.edit("layer.timing", json!({"comp":inner,"layers":[still],"in":0,"out":2}), &touched);
    p.edit("layer.setSwitch", json!({"comp":inner,"layers":[still],"switch":"video","value":false}), &touched);
    p.edit("layer.setSwitch", json!({"comp":inner,"layers":[mover],"switch":"solo","value":true}), &touched);
    p.edit("comp.settings", json!({"comp":inner,"duration":2}), &touched);
    p.edit("layer.setSwitch", json!({"layers":[layer],"switch":"collapse","value":true}), &touched);
    p.edit("layer.enableTimeRemap", json!({"layers":[layer]}), &touched);
    p.edit("project.rename", json!({"item":inner,"name":"Anders"}), &NONE);
    p.edit("layer.rename", json!({"comp":inner,"layer":mover,"name":"Anders"}), &NONE);
    p.exec("comp.open", json!({"comp":inner}));
    p.exec("comp.workArea", json!({"start":0.5,"end":1}));
    p.exec("comp.addMarker", json!({"time":1,"comment":"Notiz"}));
    p.exec("comp.open", json!({"comp":outer}));
    p.within("inner editor state", &NONE);
    let deeper = p.exec("layer.precompose", json!({"layers":[layer],"name":"Middle"}));
    let middle = deeper["layer"].as_u64().unwrap();
    p.span(middle, 1.0, 3.0);
    p.update("nested twice");
    p.edit("prop.set", json!({"comp":inner,"layer":mover,"path":"transform/opacity","value":90}), &touched);
    p.edit("prop.setExpression", json!({"comp":inner,"layer":mover,"path":"transform/rotation","expression":"time*90"}), &touched);
    p.edit("prop.set", json!({"comp":inner,"layer":mover,"path":"transform/opacity","value":70}), &touched);
}

#[test]
fn expressions_see_every_change() {
    let mut p = Preview::new();
    let base = p.solid("#203040");
    let driver = p.layer("layer.newNull", json!({"name":"Driver"}));
    let follower = p.rect("#ff0000", [20.0, 18.0]);
    p.span(follower, 1.0, 2.0);
    p.update("start");
    p.edit(
        "prop.setExpression",
        json!({"layer":follower,"path":"transform/position","expression":"thisComp.layer(\"Driver\").transform.position.valueAtTime(time-1)"}),
        &all(),
    );
    p.edit("prop.set", json!({"layer":driver,"path":"transform/position","value":[50,30,0]}), &all());
    p.edit("layer.rename", json!({"layer":driver,"name":"Other"}), &all());
    p.edit("comp.workArea", json!({"start":1,"end":2}), &NONE);
    p.edit("prop.set", json!({"layer":base,"path":"transform/opacity","value":50}), &all());
}

#[test]
fn cameras_lights_and_shadows() {
    let mut p = Preview::new();
    p.solid("#203040");
    let card = p.layer("layer.newSolid", json!({"color":"#ff8800","width":30,"height":20}));
    p.exec("layer.setSwitch", json!({"layers":[card],"switch":"threeD","value":true}));
    p.span(card, 1.0, 3.0);
    p.update("start");
    let touched = [10..30];
    let wide = p.layer("layer.newCamera", json!({"type":"oneNode","preset":"28mm"}));
    p.within("first camera", &all());
    p.span(wide, 0.0, 2.0);
    p.within("camera out point", &[19..40]);
    let close = p.layer("layer.newCamera", json!({"type":"oneNode","preset":"80mm","position":[10,18,-150]}));
    p.span(close, 2.0, 4.0);
    p.within("second camera", &[19..40]);
    p.edit("layer.setSwitch", json!({"layers":[card],"switch":"motionBlur","value":true}), &touched);
    p.edit("comp.settings", json!({"shutterAngle":360,"shutterPhase":-180}), &all());
    p.edit("prop.set", json!({"layer":wide,"path":"transform/position","value":[50,5,-90]}), &[0..21]);
    p.edit("prop.set", json!({"layer":close,"path":"transform/position","value":[5,30,-90]}), &[19..40]);
    p.edit("layer.timing", json!({"layers":[wide],"in":0,"out":1.98}), &[19..21]);
    let light = p.layer("layer.newLight", json!({"kind":"Point","position":[10,10,-60],"castsShadows":true}));
    p.within("light", &all());
    p.edit("prop.set", json!({"layer":light,"path":"lightOptions/intensity","value":50}), &all());
    p.edit("layer.timing", json!({"layers":[light],"in":0,"out":2}), &[19..40]);
    p.edit("layer.setSwitch", json!({"layers":[light],"switch":"video","value":false}), &all());
    p.edit("comp.setSwitch", json!({"switch":"draft3d","value":true}), &all());
    p.edit("comp.renderer", json!({"renderer":"advanced3d"}), &all());
}

#[test]
fn hidden_shadow_casters_still_count_with_solo() {
    let mut p = Preview::new();
    let floor = p.layer("layer.newSolid", json!({"color":"#ffffff","width":64,"height":36}));
    let caster = p.layer("layer.newSolid", json!({"color":"#ff0000","width":12,"height":12}));
    for layer in [floor, caster] {
        p.exec("layer.setSwitch", json!({"layers":[layer],"switch":"threeD","value":true}));
        p.exec("layer.castsShadows", json!({"layers":[layer],"value":"on"}));
    }
    p.exec("prop.set", json!({"layer":caster,"path":"transform/position","value":[32,18,-30]}));
    p.exec("layer.newLight", json!({"kind":"Point","position":[20,10,-120],"castsShadows":true}));
    p.exec("layer.setSwitch", json!({"layers":[floor],"switch":"solo","value":true}));
    p.update("start");
    let before = p.frames.len();
    p.edit("prop.set", json!({"layer":caster,"path":"transform/position","value":[24,18,-30]}), &all());
    assert!(p.frames.len() > before);
}

#[test]
fn masks_and_mask_blur() {
    let mut p = Preview::new();
    p.solid("#203040");
    let layer = p.solid("#ff8800");
    p.span(layer, 1.0, 3.0);
    p.update("start");
    let touched = [10..30];
    p.edit("mask.new", json!({"layer":layer,"vertices":[[10,5],[50,5],[50,30],[10,30]]}), &touched);
    let mask = {
        let id = ItemId(p.comp());
        let session = p.backend.session().unwrap();
        session.project.comp(id).unwrap().layer(LayerId(layer)).unwrap().masks().unwrap().groups().next().unwrap().uid
    };
    p.edit("mask.setVertex", json!({"layer":layer,"mask":mask,"index":0,"point":[20,15]}), &touched);
    p.edit("prop.set", json!({"layer":layer,"path":format!("masks/@{mask}/opacity"),"value":40}), &touched);
    p.edit("layer.setMask", json!({"layer":layer,"mask":mask,"inverted":true}), &touched);
    p.edit("prop.set", json!({"layer":layer,"path":format!("masks/@{mask}/feather"),"value":[4,4]}), &touched);
}

#[test]
fn text_edits() {
    let mut p = Preview::new();
    p.solid("#203040");
    let title = p.layer("layer.newText", json!({"text":"Hi","size":20,"position":[5,25]}));
    p.span(title, 1.0, 2.0);
    p.update("start");
    let touched = [10..20];
    p.edit("layer.setText", json!({"layer":title,"text":"Ho"}), &touched);
    p.edit("layer.setText", json!({"layer":title,"size":30}), &touched);
    p.edit("layer.setText", json!({"layer":title,"fill":"#00ff00"}), &touched);
    p.edit("layer.addTextAnimator", json!({"layer":title,"properties":["position"]}), &touched);
    p.edit("layer.addTextSelector", json!({"layer":title,"kind":"wiggly"}), &touched);
}

#[test]
fn composition_settings() {
    let mut p = Preview::new();
    p.solid("#203040");
    let mover = p.mover("#ff0000", 1.0, 2.0);
    p.exec("layer.setSwitch", json!({"layers":[mover],"switch":"motionBlur","value":true}));
    p.update("start");
    p.edit("comp.setSwitch", json!({"switch":"motionBlur","value":false}), &all());
    p.edit("comp.setSwitch", json!({"switch":"motionBlur","value":true}), &NONE);
    p.edit("comp.settings", json!({"shutterAngle":300}), &all());
    p.edit("comp.settings", json!({"motionBlurSamples":4}), &all());
    p.edit("prop.set", json!({"layer":mover,"path":"transform/opacity","value":50}), &[10..20]);
    p.edit("comp.settings", json!({"background":"#ff00ff"}), &all());
    p.edit("comp.settings", json!({"duration":3}), &all());
}

#[test]
fn effects_that_read_another_layer() {
    for (name, parameter) in [("ec.channel.setmatte", "takeMatteFromLayer"), ("ec.distort.displacementmap", "displacementMapLayer")] {
        let mut p = Preview::new();
        p.solid("#203040");
        let source = p.mover("#ffffff", 0.0, 4.0);
        p.exec("layer.setSwitch", json!({"layers":[source],"switch":"video","value":false}));
        let user = p.layer("layer.newText", json!({"text":"HHH","size":30,"position":[2,30]}));
        p.span(user, 1.0, 3.0);
        p.update("start");
        let touched = [10..30];
        let effect = p.effect(user, name);
        p.within(name, &touched);
        p.edit("prop.set", json!({"layer":user,"path":format!("{effect}/{parameter}"),"value":source}), &touched);
        p.edit("prop.set", json!({"layer":source,"path":"transform/scale","value":[300,300,100]}), &touched);
        p.effect(source, "Gaussian Blur");
        p.within("effect on the source", &touched);
        p.edit("layer.timing", json!({"layers":[source],"in":0,"out":2}), &[20..30]);
        p.effect(user, "Echo");
        p.within("time effect on the reader", &touched);
        p.edit("layer.timing", json!({"layers":[source],"in":0,"out":1.5}), &touched);
        p.edit("edit.clear", json!({"layers":[source]}), &touched);
    }
}

#[test]
fn layer_styles() {
    let mut p = Preview::new();
    p.solid("#203040");
    let badge = p.rect("#ff0000", [30.0, 18.0]);
    p.span(badge, 1.0, 2.0);
    p.update("start");
    let touched = [10..20];
    for style in ["dropShadow", "outerGlow", "stroke", "colorOverlay"] {
        p.edit("layer.style.add", json!({"layers":[badge],"style":style}), &touched);
    }
    p.edit("prop.set", json!({"layer":badge,"path":"layerStyles/dropShadow/distance","value":12}), &touched);
    p.edit("layer.style.toggle", json!({"layer":badge,"style":"stroke","value":false}), &touched);
    p.edit("prop.set", json!({"layer":badge,"path":"layerStyles/blendingOptions/globalLightAngle","value":10}), &all());
}

fn with_images() -> (Preview, tempfile::TempDir, Vec<ItemId>, u64) {
    let folder = tempfile::tempdir().unwrap();
    let mut p = Preview::new();
    let paths: Vec<_> = [[255, 0, 0, 255], [0, 0, 255, 90]]
        .into_iter()
        .enumerate()
        .map(|(index, color)| {
            let path = folder.path().join(format!("{index}.png"));
            image::RgbaImage::from_pixel(64, 36, image::Rgba(color)).save(&path).unwrap();
            path
        })
        .collect();
    p.solid("#203040");
    p.exec("file.import", json!({"paths":paths}));
    let items: Vec<ItemId> = p.backend.session().unwrap().project.items.values().filter(|item| matches!(item.kind, ItemKind::Footage(_))).map(|item| item.id).collect();
    let photo = p.layer("layer.addItem", json!({"item":items[0].0,"time":0,"duration":4}));
    p.span(photo, 1.0, 3.0);
    p.update("start");
    (p, folder, items, photo)
}

#[test]
fn still_images_render_once() {
    let (mut p, _folder, _, photo) = with_images();
    assert_eq!(p.frames.len(), 2);
    p.edit("layer.timing", json!({"layers":[photo],"delta":1}), &NONE);
    p.edit("prop.set", json!({"layer":photo,"path":"transform/opacity","value":50}), &[20..40]);
    assert_eq!(p.frames.len(), 3);
}

#[test]
fn replaced_media_counts_as_content() {
    let (mut p, _folder, items, photo) = with_images();
    let made = p.exec("layer.precompose", json!({"layers":[photo],"name":"Inner"}));
    let (inner, layer) = (made["comp"].as_u64().unwrap(), made["layer"].as_u64().unwrap());
    p.span(layer, 1.0, 3.0);
    let control = p.exec("essential.addMedia", json!({"comp":inner,"layer":photo}))["control"].as_u64().unwrap();
    p.update("precomposed");
    let touched = [10..30];
    p.edit("essential.set", json!({"layer":layer,"control":control,"item":items[1].0}), &touched);
    let ItemKind::Footage(footage) = &mut std::sync::Arc::make_mut(&mut p.backend.session().unwrap().project).item_mut(items[1]).unwrap().kind else { unreachable!() };
    footage.invert_alpha = true;
    assert_eq!(p.update("changed interpretation of the replacement"), (10..30).collect::<Vec<_>>());
}

#[test]
fn reloaded_media_never_shows_the_old_picture() {
    let (mut p, folder, items, _) = with_images();
    image::RgbaImage::from_pixel(64, 36, image::Rgba([0, 255, 0, 255])).save(folder.path().join("0.png")).unwrap();
    p.update("file replaced while the pool still holds the old picture");
    p.exec("file.reloadFootage", json!({"items":[items[0].0]}));
    assert!(p.update("reloaded footage").contains(&10));
}

#[test]
fn editor_only_changes_keep_every_frame() {
    let mut p = Preview::new();
    let base = p.solid("#203040");
    let mover = p.mover("#ff0000", 1.0, 2.0);
    p.update("start");
    for (command, params) in [
        ("layer.rename", json!({"layer":mover,"name":"Anders"})),
        ("layer.setComment", json!({"layers":[mover],"comment":"Notiz"})),
        ("layer.setSwitch", json!({"layers":[base],"switch":"lock","value":true})),
        ("layer.setSwitch", json!({"layers":[mover],"switch":"shy","value":true})),
        ("layer.setSwitch", json!({"layers":[mover],"switch":"audio","value":false})),
        ("layer.addMarker", json!({"layers":[mover],"time":1,"comment":"a"})),
        ("comp.addMarker", json!({"time":1,"comment":"b"})),
        ("comp.setSwitch", json!({"switch":"hideShy","value":true})),
        ("comp.workArea", json!({"start":1,"end":2})),
        ("comp.setPosterTime", json!({})),
        ("project.setProjectComment", json!({"comment":"c"})),
        ("layer.select", json!({"layers":[mover]})),
        ("time.set", json!({"time":1.5})),
    ] {
        p.edit(command, params, &NONE);
    }
}

#[test]
fn fades_and_transitions_move_and_render_only_their_range() {
    let mut p = Preview::new();
    p.solid("#203040");
    let [first, second] = [p.rect("#ff0000", [20.0, 18.0]), p.rect("#00ff00", [30.0, 18.0])];
    p.span(first, 0.0, 2.0);
    p.span(second, 2.0, 4.0);
    p.update("start");
    p.edit("layer.fade", json!({"layers":[first],"in":1}), &[0..10]);
    p.edit("layer.fade", json!({"layers":[first],"in":0.5}), &[0..5]);
    p.edit("transition.apply", json!({"layers":[first],"edge":"end","kind":"push","duration":1}), &[15..25]);
    p.edit("transition.edit", json!({"layer":first,"edge":"end","kind":"wipe"}), &[15..25]);
    p.edit("prop.set", json!({"layer":second,"path":"transform/opacity","value":50}), &[15..FRAMES]);
    p.edit("layer.setSwitch", json!({"layers":[second],"switch":"video","value":false}), &[15..FRAMES]);
    p.undo();
    p.edit("layer.timing", json!({"layers":[second],"delta":0.5}), &[15..FRAMES]);
    p.undo();
    let track = |id: &str, layers: &[u64]| json!({"id":id,"name":id,"kind":"video","layers":layers});
    let third = p.rect("#0000ff", [40.0, 18.0]);
    p.span(third, 3.0, 4.0);
    p.update("third");
    p.edit("comp.setTimelineTracks", json!({"tracks":[track("a", &[first, third]), track("b", &[second])]}), &[15..25, 30..FRAMES]);
    p.edit("transition.remove", json!({"layers":[first, second]}), &[0..5, 15..25]);
}

#[test]
fn a_held_clip_follows_the_camera_it_is_held_under() {
    let mut p = Preview::new();
    p.solid("#203040");
    let [first, second] = [p.rect("#ff0000", [20.0, 18.0]), p.rect("#00ff00", [30.0, 18.0])];
    let nest = p.layer("layer.precompose", json!({"layers":[first],"name":"Inner"}));
    p.exec("layer.timing", json!({"layers":[nest],"start":-2}));
    p.span(nest, 0.0, 2.0);
    p.span(second, 2.0, 4.0);
    p.exec("layer.setSwitch", json!({"layers":[nest, second],"switch":"threeD","value":true}));
    let early = p.layer("layer.newCamera", json!({"type":"oneNode","preset":"35mm"}));
    p.span(early, 0.0, 2.0);
    let late = p.layer("layer.newCamera", json!({"type":"oneNode","preset":"35mm"}));
    p.span(late, 2.0, 4.0);
    p.exec("transition.apply", json!({"layers":[nest],"edge":"end","duration":1,"align":"center"}));
    p.update("start");
    p.edit("prop.set", json!({"layer":early,"path":"transform/position","value":[50,5,-90]}), &[0..25]);
    p.edit("prop.set", json!({"layer":late,"path":"transform/position","value":[5,30,-90]}), &[15..FRAMES]);
}

#[test]
fn a_held_clip_follows_the_fade_of_its_matte() {
    let mut p = Preview::new();
    p.solid("#203040");
    let [first, second, matte] = [p.solid("#ff0000"), p.solid("#00ff00"), p.rect("#ffffff", [30.0, 18.0])];
    p.span(first, 0.0, 2.0);
    p.span(second, 2.0, 4.0);
    p.span(matte, 0.0, 2.0);
    p.exec("layer.setTrackMatte", json!({"layers":[first],"matte":matte,"kind":"alpha"}));
    p.exec("transition.apply", json!({"layers":[first],"edge":"end","duration":1,"align":"center"}));
    p.update("start");
    p.edit("layer.fade", json!({"layers":[matte],"out":1}), &[10..25]);
    p.edit("layer.fade", json!({"layers":[matte],"out":0.5}), &[10..25]);
}

#[test]
fn transitions_inside_a_precomp_reach_the_outer_preview() {
    let mut p = Preview::new();
    let [first, second] = [p.solid("#ff0000"), p.solid("#00ff00")];
    p.span(first, 0.0, 2.0);
    p.span(second, 2.0, 4.0);
    let inner = p.exec("layer.precompose", json!({"layers":[first, second],"name":"Inner"}))["comp"].as_u64().unwrap();
    p.update("start");
    p.edit("transition.apply", json!({"comp":inner,"layers":[first],"edge":"end","kind":"slide","duration":1}), &all());
    p.edit("transition.edit", json!({"comp":inner,"layer":first,"edge":"end","kind":"dipWhite"}), &all());
    p.undo();
}

fn random_edit(p: &mut Preview, layers: &[u64], setup: usize, next: &mut dyn FnMut(u64) -> u64) -> Option<String> {
    let layer = layers[next(layers.len() as u64) as usize];
    let other = layers[next(layers.len() as u64) as usize];
    let (a, b) = (next(35) as f64 / 10.0, next(60) as f64);
    let on = next(2) == 1;
    let (command, params) = match next(19) {
        0 => ("layer.timing", json!({"layers":[layer],"in":a,"out":(a + 0.1 + b / 20.0).min(4.0)})),
        1 => ("layer.timing", json!({"layers":[layer],"delta":a - 1.7})),
        2 => ("prop.set", json!({"layer":layer,"path":"transform/opacity","value":b + 40.0})),
        3 => ("prop.set", json!({"layer":layer,"path":"transform/rotation","value":b * 3.0})),
        4 => ("prop.addKey", json!({"layer":layer,"path":"transform/position","time":a,"value":[b, a * 10.0, 0]})),
        5 => ("layer.arrange", json!({"layers":[layer],"to":(["front","forward","backward","back"][next(4) as usize])})),
        6 => ("layer.setSwitch", json!({"layers":[layer],"switch":"video","value":on})),
        7 => ("layer.setSwitch", json!({"layers":[layer],"switch":"solo","value":on && b < 20.0})),
        8 => ("layer.setSwitch", json!({"layers":[layer],"switch":"motionBlur","value":on})),
        9 => ("layer.setSwitch", json!({"layers":[layer],"switch":"threeD","value":on})),
        10 => ("layer.setSwitch", json!({"layers":[layer],"switch":"adjustment","value":on && b < 30.0})),
        11 => ("layer.setTrackMatte", json!({"layers":[layer],"matte":if on { json!(other) } else { Json::Null },"kind":"alpha"})),
        12 => ("layer.setParent", json!({"layers":[layer],"parent":if on { json!(other) } else { Json::Null }})),
        13 => ("layer.setBlendMode", json!({"layers":[layer],"mode":(["Normal","Multiply","Screen"][next(3) as usize])})),
        14 => ("effect.apply", json!({"layers":[layer],"effect":(["Echo","Noise","Gaussian Blur","Transform"][next(4) as usize])})),
        15 => ("effect.removeAll", json!({"layers":[layer]})),
        16 => ("layer.fade", json!({"layers":[layer],"in":a / 3.0,"out":b / 40.0,"curve":(["linear","smooth","exponential"][next(3) as usize])})),
        17 => ("transition.apply", json!({"layers":[layer, other],"edge":(["start","end","both"][next(3) as usize]),"duration":0.1 + a / 3.0,
            "kind":(["dissolve","dipBlack","wipe","push","slide","zoom","blur"][next(7) as usize])})),
        _ if p.undo_steps() > setup => ("edit.undo", json!({})),
        _ => return None,
    };
    let label = format!("{command} {params}");
    p.backend.exec(command, params).ok().map(|_| label)
}

#[test]
fn random_edit_sequences_never_show_outdated_pixels() {
    (1..=8u64).into_par_iter().for_each(|seed| {
        let mut state = seed.wrapping_mul(0x9e37_79b9_7f4a_7c15);
        let mut next = |bound: u64| {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            state % bound
        };
        let mut p = Preview::new();
        p.solid("#203040");
        let layers = [
            p.layer("layer.newSolid", json!({"color":"#ff8800","width":40,"height":20})),
            p.mover("#ff0000", 0.5, 2.5),
            p.rect("#00ff00", [40.0, 10.0]),
            p.layer("layer.newText", json!({"text":"Hi","size":20,"position":[10,25]})),
            p.layer("layer.newNull", json!({})),
            p.layer("layer.newCamera", json!({"type":"oneNode","preset":"35mm"})),
            p.layer("layer.newLight", json!({"kind":"Point","position":[20,10,-80],"castsShadows":true})),
        ];
        let mut history = vec!["start".to_string()];
        let setup = p.undo_steps();
        for _ in 0..48 {
            p.update(&format!("seed {seed}: {history:#?}"));
            history.extend(random_edit(&mut p, &layers, setup, &mut next));
        }
        assert!(history.len() > 30, "seed {seed}: too few edits worked");
    });
}
