use l8engine_keyframe::Value as KV;
use l8engine_project::{ItemId, LayerId, LayerSource, LightKind, build};
use serde_json::{Value, json};

use super::{Session, bad, comp_of, one_of, set_static};
use crate::cmd::app_more::grouped;
use crate::cmd::edit::clear_layers;
use crate::cmd::model3d::use_advanced_3d;
use crate::cmd::{b_p, comp_id, f_p, str_p};
use crate::{EngineError, Result};

const CMD: &str = "scene3d.lighting";
const LIGHT_TAG: &str = "l8:light";
const SKY_NAME: &str = "Licht: Umgebung";
const REFERENCE_SIDE: f64 = 1920.0;
const MAX_INTENSITY: f64 = 1000.0;

#[derive(Clone, Copy)]
struct Lamp {
    name: &'static str,
    kind: LightKind,
    from: [f64; 3],
    color: [f64; 3],
    intensity: f64,
    shadow: Option<[f64; 2]>,
    cone: f64,
}

struct Rig {
    look: u32,
    environment: f64,
    lamps: &'static [Lamp],
}

const SUN: Lamp =
    Lamp { name: "Licht: Hauptlicht", kind: LightKind::Parallel, from: [-700.0, -900.0, -1100.0], color: [1.0, 0.98, 0.95], intensity: 65.0, shadow: Some([45.0, 28.0]), cone: 90.0 };

const RIGS: [(&str, Option<Rig>); 6] = [
    ("studio", Some(Rig { look: 1, environment: 100.0, lamps: &[SUN] })),
    ("daylight", Some(Rig { look: 2, environment: 70.0, lamps: &[Lamp { intensity: 95.0, color: [1.0, 0.96, 0.88], shadow: Some([60.0, 12.0]), ..SUN }] })),
    (
        "sunset",
        Some(Rig { look: 3, environment: 90.0, lamps: &[Lamp { from: [1200.0, -420.0, -800.0], color: [1.0, 0.62, 0.34], intensity: 100.0, shadow: Some([60.0, 18.0]), ..SUN }] }),
    ),
    (
        "neon",
        Some(Rig {
            look: 4,
            environment: 130.0,
            lamps: &[
                Lamp { name: "Licht: Pink", kind: LightKind::Point, from: [-900.0, -120.0, -500.0], color: [1.0, 0.16, 0.72], intensity: 80.0, shadow: None, ..SUN },
                Lamp { name: "Licht: Cyan", kind: LightKind::Point, from: [900.0, -120.0, -500.0], color: [0.1, 0.72, 1.0], intensity: 80.0, shadow: None, ..SUN },
            ],
        }),
    ),
    (
        "spotlight",
        Some(Rig {
            look: 5,
            environment: 60.0,
            lamps: &[Lamp { name: "Licht: Spot", kind: LightKind::Spot, from: [-380.0, -1250.0, -900.0], intensity: 170.0, shadow: Some([85.0, 16.0]), cone: 58.0, ..SUN }],
        }),
    ),
    ("none", None),
];

fn is_preset_name(name: &str) -> bool {
    name == SKY_NAME || RIGS.iter().flat_map(|(_, rig)| rig).flat_map(|rig| rig.lamps).any(|lamp| lamp.name == name)
}

pub(super) struct Setup {
    pub intensity: f64,
    pub shadows: bool,
    pub rotation: f64,
}

impl Default for Setup {
    fn default() -> Self {
        Setup { intensity: 100.0, shadows: true, rotation: 0.0 }
    }
}

pub(super) fn ensure(s: &mut Session, cid: ItemId) -> Result<()> {
    if comp_of(s, cid)?.layers.iter().any(|l| l.is_light()) {
        return Ok(());
    }
    install(s, cid, "studio", &Setup::default()).map(|_| ())
}

pub(super) fn install(s: &mut Session, cid: ItemId, preset: &str, setup: &Setup) -> Result<Vec<LayerId>> {
    let rig = one_of(CMD, "preset", preset, &RIGS)?;
    let old: Vec<LayerId> = comp_of(s, cid)?.layers.iter().filter(|l| l.comment == LIGHT_TAG && is_preset_name(&l.name)).map(|l| l.id).collect();
    if !old.is_empty() {
        let mut selected = s.state.selected_layers.clone();
        clear_layers(s, cid, &old)?;
        selected.retain(|l| !old.contains(l));
        s.state.selected_layers = selected;
    }
    let comp = comp_of(s, cid)?.clone();
    let (w, h) = (comp.width as f64, comp.height as f64);
    let unit = w.max(h) / REFERENCE_SIDE;
    s.edit("3D Lighting", None, |proj, _| {
        let mut made = vec![];
        if let Some(rig) = rig {
            let size = (comp.width, comp.height);
            for lamp in rig.lamps.iter().rev() {
                let mut l = build::layer(proj, &comp, lamp.name, LayerSource::Light { kind: lamp.kind }, size, None);
                let position = [w / 2.0 + lamp.from[0] * unit, h / 2.0 + lamp.from[1] * unit, lamp.from[2] * unit];
                set_static(&mut l, "transform/position", KV::Vec3(position));
                set_static(&mut l, "transform/poi", KV::Vec3([w / 2.0, h / 2.0, 0.0]));
                set_static(&mut l, "lightOptions/color", KV::Color([lamp.color[0], lamp.color[1], lamp.color[2], 1.0]));
                set_static(&mut l, "lightOptions/intensity", KV::Scalar(lamp.intensity * setup.intensity / 100.0));
                set_static(&mut l, "lightOptions/coneAngle", KV::Scalar(lamp.cone));
                if let Some([darkness, softness]) = lamp.shadow.filter(|_| setup.shadows) {
                    set_static(&mut l, "lightOptions/castsShadows", KV::Bool(true));
                    set_static(&mut l, "lightOptions/shadowDarkness", KV::Scalar(darkness));
                    set_static(&mut l, "lightOptions/shadowDiffusion", KV::Scalar(softness * unit));
                }
                made.push(l);
            }
            let mut sky = build::layer(proj, &comp, SKY_NAME, LayerSource::Light { kind: LightKind::Environment }, size, None);
            set_static(&mut sky, "lightOptions/look", KV::Enum(rig.look));
            set_static(&mut sky, "lightOptions/intensity", KV::Scalar(rig.environment * setup.intensity / 100.0));
            set_static(&mut sky, "lightOptions/rotation", KV::Scalar(setup.rotation));
            made.push(sky);
            use_advanced_3d(proj, cid)?;
        }
        let ids: Vec<LayerId> = made.iter().rev().map(|l| l.id).collect();
        let target = proj.comp_mut(cid).ok_or(EngineError::NoComp)?;
        for mut l in made {
            l.comment = LIGHT_TAG.to_string();
            target.layers.insert(0, l);
        }
        Ok(ids)
    })
}

pub(super) fn lighting(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    let preset = str_p(p, "preset").ok_or_else(|| bad(CMD, "missing `preset` (studio|daylight|sunset|neon|spotlight|none)"))?.to_string();
    let intensity = f_p(p, "intensity").unwrap_or(100.0);
    if !intensity.is_finite() || !(0.0..=MAX_INTENSITY).contains(&intensity) {
        return Err(bad(CMD, format!("intensity: 0 to {MAX_INTENSITY} %")));
    }
    let rotation = f_p(p, "rotation").filter(|r| r.is_finite()).unwrap_or(0.0);
    let setup = Setup { intensity, shadows: b_p(p, "shadows").unwrap_or(true), rotation };
    let layers = grouped(s, "3D Lighting", |s| install(s, cid, &preset, &setup))?;
    Ok(json!({"preset": preset.to_ascii_lowercase(), "layers": layers.iter().map(|l| l.0).collect::<Vec<_>>()}))
}
