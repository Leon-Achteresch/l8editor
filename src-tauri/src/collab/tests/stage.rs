use super::support::*;
use crate::l8engine::Engine;
use l8engine_engine::project::{Layer, LayerId, PropGroup};
use l8engine_engine::time::Tick;
use serde_json::{Value, json};
use std::path::Path;

pub struct Call {
    pub before: Vec<(&'static str, Value)>,
    pub params: Value,
    pub view: Value,
}

pub struct Stage {
    pub comp: Value,
    solid: u64,
    text: u64,
    shape: u64,
    camera: Value,
    sun: Value,
    nested: Value,
    sound: Value,
    inner: Value,
    sheet: Value,
    folder: Value,
    mask: u64,
    tint: u64,
    rectangle: u64,
    keys: Value,
    source_text: u64,
    rotation: u64,
}

fn with_layer<T: Send + 'static>(engine: &Engine, id: u64, read: impl Fn(&Layer) -> T) -> T {
    let project = project(engine);
    let found = project.comps().find_map(|(_, comp)| comp.layer(LayerId(id)));
    read(found.unwrap())
}

fn last_group(props: &PropGroup, name: &str) -> u64 {
    props.sub(name).unwrap().groups().last().unwrap().uid
}

fn new_layer(engine: &Engine, command: &str, params: Value) -> Value {
    must(engine, command, params)["layer"].clone()
}

fn joined(mut params: Value, more: Value) -> Value {
    params.as_object_mut().unwrap().extend(more.as_object().cloned().unwrap());
    params
}

impl Stage {
    pub fn build(engine: &Engine, sound: &Path) -> Self {
        let new_comp = |name: &str, duration: u32, rate: u32| {
            must(engine, "comp.new", json!({"name":name,"width":64,"height":64,"duration":duration,"frameRate":rate}))["comp"].clone()
        };
        let inner = new_comp("Innen", 10, 25);
        layer(engine, "Innenfläche");
        let comp = new_comp("Falle", 80_000, 1000);
        let solid = layer(engine, "Fläche");
        for (path, value) in
            [("transform/scale", json!([10, 10])), ("transform/position", json!([1, 1])), ("transform/opacity", json!(10)), ("transform/rotation", json!(10))]
        {
            for (time, value) in [(-80_000.0, value.clone()), (80_000.0, json!(value.as_f64().map_or(json!([90, 90]), |_| json!(90))))] {
                must(engine, "prop.addKey", json!({"layer":solid,"path":path,"time":time,"value":value}));
            }
        }
        must(engine, "layer.addMask", json!({"layer":solid}));
        must(engine, "layer.addMarker", json!({"layer":solid,"time":1,"comment":"x"}));
        for effect in [BLUR_EFFECT, "Tint"] {
            must(engine, "effect.apply", json!({"layers":[solid],"effect":effect}));
        }
        let text = new_layer(engine, "layer.newText", json!({"text":"AA Welt"})).as_u64().unwrap();
        for (path, value) in [("transform/position", json!([5, 5])), ("transform/rotation", json!(5))] {
            for (time, value) in [(0, value.clone()), (1, value.as_f64().map_or(json!([9, 9]), |_| json!(9)))] {
                must(engine, "prop.addKey", json!({"layer":text,"path":path,"time":time,"value":value}));
            }
        }
        let shape = new_layer(engine, "layer.newShape", json!({"kind":"rect","stroke":"#ffffff","strokeWidth":2})).as_u64().unwrap();
        for id in [text, shape] {
            must(engine, "layer.timing", json!({"layers":[id],"out":4}));
        }
        new_layer(engine, "layer.newNull", json!({}));
        let camera = new_layer(engine, "layer.newCamera", json!({}));
        let sun = new_layer(engine, "layer.newLight", json!({"kind":"Environment"}));
        let nested = new_layer(engine, "layer.addItem", json!({"item":inner,"time":0,"in":2,"out":6}));
        let imported = must(engine, "file.import", json!({"paths":[sound],"addToComp":false}));
        let sound = new_layer(engine, "layer.addItem", json!({"item":imported["items"][0],"time":0,"in":1,"out":4}));
        let folder = must(engine, "project.newFolder", json!({"name":"Ordner"}))["item"].clone();
        must(engine, "comp.addMarker", json!({"time":1}));
        must(engine, "view.addGuide", json!({"position":10}));

        let (mask, tint, sheet) =
            with_layer(engine, solid, |layer| (last_group(&layer.props, "masks"), last_group(&layer.props, "effects"), json!(layer.source.item())));
        let (keys, rotation, source_text) = with_layer(engine, text, |layer| {
            let position = layer.props.prop("transform/position").unwrap();
            let keys: Vec<Value> = position.keys.iter().map(|key| json!({"layer":layer.id,"prop":position.uid,"time":key.time})).collect();
            (json!(keys), layer.props.prop("transform/rotation").unwrap().uid, layer.props.prop("text/sourceText").unwrap().uid)
        });
        let rectangle = with_layer(engine, shape, |layer| last_group(&layer.props, "contents"));
        Self { comp, solid, text, shape, camera, sun, nested, sound, inner, sheet, folder, mask, tint, rectangle, keys, source_text, rotation }
    }

    fn only(&self, layers: Value) -> Value {
        json!({"active_comp":self.comp,"selected_layers":layers,"selected_props":[],"selected_keys":[],"selected_vertices":[],"project_selection":[]})
    }

    fn planned(&self, engine: &Engine, command: &str) -> Option<Value> {
        let (comp, text) = (&self.comp, self.text);
        Some(match command {
            "anim.applyPeakPattern" => {
                must(engine, "layer.select", json!({"layers":[text]}));
                let target = json!({"comp":comp,"layer":text,"prop":self.rotation});
                let settings = json!({"startSeconds":2,"durationSeconds":1,"peakFraction":0.25,"delta":[40]});
                let plan = must(engine, "anim.peakPlan", json!({"target":target,"settings":settings}));
                json!({"target":plan["target"],"settings":plan["settings"],"expectedPlan":plan,"confirmPattern":true})
            }
            "audio.setFades" => {
                must(engine, "layer.select", json!({"layers":[self.sound]}));
                let state = must(engine, "audio.fadeState", json!({"target":{"comp":comp,"layer":self.sound}}));
                json!({"target":state["target"],"revision":state["revision"],"projectEpoch":state["projectEpoch"],"fades":{"fadeInMs":100,"fadeOutMs":200}})
            }
            "keys.setupLoop" => {
                let prop = self.keys[0]["prop"].clone();
                must(engine, "layer.select", json!({"layers":[text]}));
                must(engine, "prop.select", json!({"layer":text,"path":"transform/position"}));
                let target = json!({"comp":comp,"layer":text,"prop":prop});
                let source = must(engine, "keys.loopSource", target.clone());
                let plan = must(engine, "keys.loopPlan", json!({"target":target,"periodSeconds":1,"offsetSeconds":0,"expectedSource":source}));
                json!({"target":target,"periodSeconds":plan["settings"]["periodSeconds"],"offsetSeconds":plan["settings"]["offsetSeconds"],"expectedPlan":plan,"confirmLoop":true})
            }
            "text.importSrt" => {
                must(engine, "layer.select", json!({"layers":[text]}));
                let mut params = json!({"comp":comp,"text":"1\n00:00:01,000 --> 00:00:02,000\nHallo","animation":"typewriter"});
                params["expectedPreview"] = must(engine, "text.srtPreview", params.clone());
                params["confirmImport"] = json!(true);
                params
            }
            "text.replaceMatches" => {
                let search = must(engine, "text.searchContent", json!({"comps":[comp],"needle":"AA"}));
                let selected = json!([{"comp":comp,"layer":text,"prop":self.source_text,"start":0,"end":2}]);
                let mut params = json!({"comps":[comp],"needle":"AA","selected":selected,"replacement":"BB","expectedSearch":search});
                let plan = must(engine, "text.replacePlan", params.clone());
                params.as_object_mut().unwrap().remove("expectedSearch");
                params["expectedPlan"] = plan;
                params["confirmReplace"] = json!(true);
                params
            }
            "view.applyGuideProfile" => {
                let mut profile: Value = serde_json::from_str(include_str!("../../../../src/editor/viewer/guides/test/guide-profile.json")).unwrap();
                (profile["document"]["width"], profile["document"]["height"]) = (json!(64), json!(64));
                profile["document"]["guides"][2]["position"] = json!(24);
                let revision = engine.with(|backend| backend.session().unwrap().revision).unwrap().recv().unwrap();
                json!({"comp":comp,"expectedRevision":revision,"confirmAppend":true,"profile":profile})
            }
            _ => return None,
        })
    }

    pub fn call(&self, engine: &Engine, command: &str) -> Option<Call> {
        let Self { comp, solid, text, shape, camera, sun, nested, inner, sheet, folder, mask, tint, rectangle, keys, .. } = self;
        let position = "transform/position";
        let on_mask = |more: Value| joined(json!({"layer":solid,"mask":mask}), more);
        let on_tint = |more: Value| joined(json!({"layer":solid,"effect":tint}), more);
        let on_group = |more: Value| joined(json!({"layer":solid,"prop":tint}), more);
        let solid_text = || vec![("scene3d.make3d", json!({"layers":[text]}))];
        let mut view = self.only(json!([text]));
        let mut before = Vec::new();
        let params = match command {
            "anim.applyBuiltinPreset" => {
                let presets = must(engine, "anim.builtinPresets", json!({}));
                json!({"preset":presets[0]["id"],"layers":[text]})
            }
            "audio.setFades" => {
                view = self.only(json!([self.sound]));
                self.planned(engine, command)?
            }
            "camera.fromView" => {
                view["views3d"] = json!({comp.to_string():{"current":"Front"}});
                json!({})
            }
            "camera.setFocusToLayer" => {
                before = solid_text();
                json!({"camera":camera,"layer":text})
            }
            "comp.deleteAllMarkers" | "view.clearGuides" | "view.convertGuides" => json!({}),
            "comp.responsiveTime" => {
                view["times"] = json!({comp.to_string():Tick::from_seconds_f64(1.0)});
                json!({"op":"intro"})
            }
            "comp.scale" => json!({"factor":2}),
            "comp.setTimelineTracks" => {
                json!({"tracks":[{"id":"v1","name":"Spur","kind":"video","layers":[text]}]})
            }
            "edit.paste" => {
                before.push(("edit.copy", json!({})));
                json!({})
            }
            "edit.pasteReversedKeyframes" => {
                view["selected_keys"] = keys.clone();
                before.push(("keys.copy", json!({})));
                json!({})
            }
            "edit.undo" | "edit.redo" => {
                before.push(("layer.rename", json!({"layer":text,"name":"Neu"})));
                if command == "edit.redo" {
                    before.push(("edit.undo", json!({})));
                }
                json!({})
            }
            "effect.apply" => json!({"effect":BLUR_EFFECT,"layers":[solid]}),
            "effect.applyLast" => {
                before.push(("effect.apply", json!({"effect":BLUR_EFFECT,"layers":[solid]})));
                json!({"layers":[solid]})
            }
            "effect.copy" | "effect.duplicate" | "effect.remove" | "effect.reset" | "effect.toggle" | "effect.swapTintColors" => on_tint(json!({})),
            "effect.paste" => {
                before.push(("effect.copy", on_tint(json!({}))));
                json!({"layers":[solid]})
            }
            "effect.reorder" => on_tint(json!({"index":1})),
            "effect.setLabel" => on_tint(json!({"label":"Red"})),
            "keys.move" | "keys.nudge" | "keys.quickOffset" | "keys.setLabel" => {
                view["selected_keys"] = keys.clone();
                match command {
                    "keys.nudge" => json!({"frames":2}),
                    "keys.setLabel" => json!({"label":"Red"}),
                    _ => json!({"delta":0.5}),
                }
            }
            "keys.paste" => {
                view["selected_keys"] = keys.clone();
                before.push(("keys.copy", json!({})));
                json!({"layers":[text],"path":position})
            }
            "keys.set" => json!({"layer":text,"path":position,"time":0,"newTime":0.5}),
            "keys.setEase" => {
                json!({"layer":text,"path":position,"time":0,"side":"out","speed":10,"influence":40})
            }
            "keys.setSpatialTangents" => json!({"layer":text,"path":position,"time":0,"out":[5,5]}),
            "keys.setupLoop" => {
                view["selected_keys"] = keys.clone();
                view["selected_props"] = json!([[text, keys[0]["prop"]]]);
                self.planned(engine, command)?
            }
            "layer.addItem" => json!({"item":inner}),
            "layer.addMask" | "mask.removeAll" => json!({"layer":solid}),
            "layer.addShapeItem" => json!({"layer":shape,"kind":"repeater"}),
            "layer.addTextAnimator" => json!({"layer":text,"properties":["opacity"]}),
            "layer.addTextAnimatorProperty" => {
                before.push(("layer.addTextAnimator", json!({"layer":text,"properties":["opacity"]})));
                json!({"layer":text,"property":"scale"})
            }
            "layer.applyTextPreset" => json!({"layer":text,"preset":"typewriter"}),
            "layer.cameraSettings" => json!({"layer":camera}),
            "layer.castsShadows" => {
                before = solid_text();
                json!({"layers":[text]})
            }
            "layer.enablePerChar3D" => json!({"layer":text,"enabled":true}),
            "layer.enableTimeRemap" | "layer.freezeFrame" | "layer.freezeOnLastFrame" | "layer.slipBack" | "layer.slipForward" => json!({"layers":[nested]}),
            "layer.slip" => json!({"layers":[nested],"delta":0.5}),
            "layer.environment" => json!({"layers":[solid],"on":true}),
            "layer.mask.set" => on_mask(json!({"field":"feather","value":3})),
            "layer.mask.shape" => on_mask(json!({"rect":[0,0,5,5]})),
            "layer.quickOffset" => json!({"layers":[text,shape],"delta":1}),
            "layer.lightSettings" => json!({"layer":sun}),
            "layer.rename" => json!({"layer":text,"name":"Neu"}),
            "layer.settings" => {
                view = self.only(json!([solid]));
                json!({"layer":solid})
            }
            "layer.stretchInToTime" | "layer.stretchOutToTime" => {
                view["times"] = json!({comp.to_string():Tick::from_seconds_f64(2.0)});
                json!({"layers":[text]})
            }
            "layer.replaceSource" => json!({"layers":[nested],"item":sheet}),
            "layer.sequence" => json!({"layers":[text,shape]}),
            "layer.setComment" => json!({"layers":[text],"comment":"x"}),
            "layer.setMask" => on_mask(json!({"inverted":true})),
            "layer.setParent" => json!({"layers":[text],"parent":shape}),
            "layer.setText" => json!({"layer":text,"text":"Neu"}),
            "layer.setTrackMatte" => json!({"layer":text,"matte":shape}),
            "layer.setTransform" => json!({"layers":[text],"prop":"position","value":[1,1]}),
            "layer.style.remove" | "layer.style.toggle" => {
                before.push(("layer.style.dropShadow", json!({"layers":[text]})));
                json!({"layer":text,"style":"dropShadow"})
            }
            "light.environmentBackground" => {
                before.push(("layer.environment", json!({"layers":[solid],"on":true})));
                json!({"layer":sun})
            }
            "markers.convert" | "markers.delete" => json!({"index":0}),
            "markers.set" => json!({"index":0,"time":2,"comment":"x"}),
            "mask.addVertex" => on_mask(json!({"point":[1,1]})),
            "mask.convertVertex" => on_mask(json!({"index":0})),
            "mask.setVertex" => on_mask(json!({"index":0,"point":[1,1]})),
            "mask.insertVertex" => on_mask(json!({"segment":0})),
            "mask.deleteVertices" | "mask.moveVertices" | "path.setFirstVertex" => {
                view = self.only(json!([solid]));
                view["selected_vertices"] = json!([{"layer":solid,"mask":mask,"index":1}]);
                if command == "mask.moveVertices" { json!({"delta":[1,1]}) } else { json!({}) }
            }
            "mask.featherPoint.add" => on_mask(json!({"segment":0,"t":0.5,"radius":3})),
            "mask.featherPoint.remove" | "mask.featherPoint.set" => {
                before.push(("mask.featherPoint.add", on_mask(json!({"segment":0,"t":0.5,"radius":3}))));
                on_mask(if command.ends_with("set") { json!({"index":0,"radius":5}) } else { json!({"index":0}) })
            }
            "mask.new" => json!({"layer":solid,"vertices":[[0,0],[5,0],[5,5]],"closed":true}),
            "mask.remove" => on_mask(json!({})),
            "mask.setClosed" => on_mask(json!({"closed":false})),
            "material.duplicateAssign" => {
                before = solid_text();
                before.push(("scene3d.make3d", json!({"layers":[shape]})));
                before.push(("material.preset", json!({"layers":[text],"preset":"metal"})));
                json!({"layers":[text,shape]})
            }
            "material.preset" => json!({"layers":[text],"preset":"glass"}),
            "path.freeTransform" => on_mask(json!({"scale":50})),
            "path.groupShapes" | "path.ungroupShapes" => {
                view = self.only(json!([shape]));
                view["selected_props"] = json!([[shape, rectangle]]);
                json!({"layer":shape,"items":[rectangle]})
            }
            "project.delete" | "project.duplicate" => json!({"items":[inner]}),
            "project.move" => json!({"items":[inner],"folder":folder}),
            "project.rename" => json!({"item":inner,"name":"Neu"}),
            "project.setComment" => json!({"items":[inner],"comment":"x"}),
            "project.setLabel" => json!({"items":[inner],"label":"Red"}),
            "prop.addKey" | "prop.set" => {
                json!({"layer":text,"path":"transform/opacity","value":50})
            }
            "prop.reset" | "prop.toggleAnimation" | "prop.toggleKey" => {
                json!({"layer":text,"path":"transform/opacity"})
            }
            "prop.duplicateGroup" | "prop.removeGroup" => on_group(json!({})),
            "prop.moveGroup" => on_group(json!({"index":1})),
            "prop.renameGroup" => on_group(json!({"name":"Neu"})),
            "prop.setGroupEnabled" => on_group(json!({"value":false})),
            "prop.editGradient" => {
                before.push(("layer.style.gradientOverlay", json!({"layers":[text]})));
                json!({"layer":text,"path":"layerStyles/gradientOverlay/colors"})
            }
            "scene3d.make3d" => json!({"layers":[text]}),
            "shape.dashes.add" => json!({"layer":shape}),
            "shape.dashes.remove" => {
                before.push(("shape.dashes.add", json!({"layer":shape})));
                json!({"layer":shape})
            }
            "shape.fillStroke" => json!({"layers":[shape],"fill":"#00ff00"}),
            "shape.newPath" => json!({"vertices":[[0,0],[5,0],[5,5]]}),
            "shape.stroke.taper" => json!({"layer":shape,"startLength":10}),
            "shape.stroke.wave" => json!({"layer":shape,"amount":10}),
            "transition.edit" => {
                before.push(("transition.apply", json!({"layers":[text],"edge":"start","kind":"dissolve"})));
                json!({"layer":text,"edge":"start","duration":0.2})
            }
            "view.moveGuide" => json!({"index":0,"position":5}),
            "view.removeGuide" => json!({"index":0}),
            _ => self.planned(engine, command)?,
        };
        Some(Call { before, params, view })
    }
}
