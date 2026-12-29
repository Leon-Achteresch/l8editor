use l8engine_keyframe::{Keyframe, Value as KV};
use l8engine_project::{ItemId, LayerId, LayerSource};
use l8engine_render::content_bounds;
use serde_json::{Value, json};

use super::solid::{Shape, add_model, centre_model, ensure_solid, is_extrudable, model_of};
use super::{Session, Span, animate, bad, camera, comp_of, has_free_position, is_animated, layer_id, layer_mut, layer_of, lighting, material, set_static, span_p, with_ctx};
use crate::{EngineError, Result};
use crate::cmd::app_more::grouped;
use crate::cmd::layer::{color_p, start_at};
use crate::cmd::{b_p, comp_id, resolve_layer, str_p};

const CMD: &str = "scene3d.template";
const REVEAL_SECONDS: f64 = 1.4;
const TITLE_WIDTH: f64 = 0.76;
const TITLE_HEIGHT: f64 = 0.5;
const LOGO_SHARE: f64 = 0.62;
const TITLE_FONT: &str = "Inter";
const TITLE_STYLE: &str = "Bold";
const LETTER_WIDTH: f64 = 0.62;
const LINE_HEIGHT: f64 = 1.2;
const MAX_TITLE_LINES: usize = 6;
const WORTH_A_LINE: f64 = 1.25;

struct Scene {
    cid: ItemId,
    span: Span,
    size: [f64; 2],
    color: Option<[f32; 3]>,
    material: Option<String>,
    lighting: Option<String>,
}

impl Scene {
    fn middle(&self) -> [f64; 2] {
        [self.size[0] / 2.0, self.size[1] / 2.0]
    }

    fn unit(&self) -> f64 {
        self.size[0].min(self.size[1])
    }

    fn finish(&self, s: &mut Session, layers: &[LayerId], usual: &str, color: [f32; 3]) -> Result<()> {
        material::finish(s, self.cid, layers, self.material.as_deref().unwrap_or(usual))?;
        let t = s.time_of(self.cid);
        layers.iter().try_for_each(|l| material::paint(s, self.cid, *l, self.color.unwrap_or(color), t))
    }

    fn light(&self, s: &mut Session, usual: &str) -> Result<()> {
        lighting::install(s, self.cid, self.lighting.as_deref().unwrap_or(usual), &Default::default()).map(|_| ())
    }

    fn reveal(&self) -> Span {
        let end = self.span.start + l8engine_time::Tick::from_seconds_f64(REVEAL_SECONDS);
        Span { start: self.span.start, end: end.min(self.span.end) }
    }

    fn turn(&self, s: &mut Session, lid: LayerId, span: &Span, from: f64, to: f64, even: bool) -> Result<()> {
        let key = |t, v| if even { Keyframe::new(t, KV::Scalar(v)) } else { Keyframe::new(t, KV::Scalar(v)).eased() };
        s.edit("3D Template", None, |proj, _| animate(proj, self.cid, lid, "transform/rotationY", vec![key(span.start, from), key(span.end, to)]))
    }

    fn appear(&self, s: &mut Session, lid: LayerId, span: &Span) -> Result<()> {
        let key = |t, v| Keyframe::new(t, KV::Scalar(v)).eased();
        s.edit("3D Template", None, |proj, _| {
            animate(proj, self.cid, lid, "transform/opacity", vec![key(span.start, 0.0), key(span.at(0.45), 100.0)])?;
            let l = layer_mut(proj, self.cid, lid)?;
            if !has_free_position(l) {
                return Ok(());
            }
            let rest = l.props.prop("transform/position").map_or([0.0; 3], |p| p.value.as_vec3());
            let far = [rest[0], rest[1], rest[2] + self.unit() * 0.9];
            let at = |t, v| Keyframe::new(t, KV::Vec3(v)).eased();
            animate(proj, self.cid, lid, "transform/position", vec![at(span.start, far), at(span.end, rest)])
        })
    }

    fn sweep_reflections(&self, s: &mut Session) -> Result<()> {
        let sky = comp_of(s, self.cid)?.layers.iter().find(|l| l.props.prop("lightOptions/look").is_some()).map(|l| l.id);
        let Some(sky) = sky else { return Ok(()) };
        let key = |t, v| Keyframe::new(t, KV::Scalar(v));
        s.edit("3D Template", None, |proj, _| animate(proj, self.cid, sky, "lightOptions/rotation", vec![key(self.span.start, -50.0), key(self.span.end, 50.0)]))
    }

    fn put(&self, s: &mut Session, lid: LayerId, path: &str, value: KV) -> Result<()> {
        s.edit("3D Template", None, |proj, _| {
            let l = layer_mut(proj, self.cid, lid)?;
            if !is_animated(l, path) {
                set_static(l, path, value);
            }
            Ok(())
        })
    }

    fn solid(&self, s: &mut Session, params: Value) -> Result<LayerId> {
        let mut params = params;
        params["comp"] = json!(self.cid.0);
        layer_id(&s.execute("layer.newPrimitive", params)?)
    }

    fn text(&self, s: &mut Session, text: &str, name: &str, room: [f64; 2]) -> Result<LayerId> {
        let size = self.unit() * 0.24;
        let text = wrapped(text, [room[0] / size, room[1] / size]);
        let made = s.execute(
            "layer.newText",
            json!({"comp": self.cid.0, "name": name, "text": text, "size": size, "position": self.middle(), "justify": "center", "font": TITLE_FONT, "style": TITLE_STYLE}),
        )?;
        let lid = layer_id(&made)?;
        let bounds = with_ctx(s, self.cid, |ctx| ctx.comp.layer(lid).and_then(|l| content_bounds(ctx, l)))?;
        let Some(b) = bounds.filter(|b| b[2] > b[0] && b[3] > b[1]) else {
            return Err(bad(CMD, "the text has no visible characters"));
        };
        let fit = (room[0] / (b[2] - b[0])).min(room[1] / (b[3] - b[1])).min(1.0);
        if fit < 1.0 {
            s.execute("layer.setText", json!({"comp": self.cid.0, "layer": lid.0, "size": (size * fit).max(1.0)}))?;
        }
        ensure_solid(s, self.cid, lid, &Shape::default())?;
        let [x, y] = self.middle();
        self.put(s, lid, "transform/position", KV::Vec3([x, y, 0.0]))?;
        Ok(lid)
    }

    fn backdrop(&self, s: &mut Session) -> Result<()> {
        let made = s.execute("layer.newSolid", json!({"comp": self.cid.0, "name": "Hintergrund", "color": "#20222b"}))?;
        let lid = layer_id(&made)?;
        s.execute("effect.apply", json!({"comp": self.cid.0, "layers": [lid.0], "effect": "ec.generate.gradientramp"}))?;
        let [w, h] = self.size;
        for (path, value) in [
            ("start", json!([w / 2.0, h * 0.42])),
            ("startColor", json!([0.24, 0.26, 0.33, 1.0])),
            ("end", json!([w / 2.0, h * 0.42 + w.max(h) * 0.62])),
            ("endColor", json!([0.035, 0.038, 0.055, 1.0])),
            ("shape", json!(1)),
        ] {
            s.execute("prop.set", json!({"comp": self.cid.0, "layer": lid.0, "path": format!("effects/#1/{path}"), "value": value}))?;
        }
        s.edit("3D Template", None, |proj, _| {
            let layers = &mut proj.comp_mut(self.cid).ok_or(EngineError::NoComp)?.layers;
            let at = layers.iter().position(|l| l.id == lid);
            if let Some(at) = at {
                let mut backdrop = layers.remove(at);
                start_at(&mut backdrop, l8engine_time::Tick::ZERO);
                layers.push(backdrop);
            }
            Ok(())
        })
    }

    fn shadow_floor(&self, s: &mut Session, y: f64) -> Result<LayerId> {
        let side = self.size[0].max(self.size[1]) * 3.0;
        let lid = self.solid(s, json!({"kind": "plane", "name": "Schattenboden", "width": side, "height": side, "acceptsShadows": "only"}))?;
        let [x, _] = self.middle();
        self.put(s, lid, "transform/position", KV::Vec3([x, y, 0.0]))?;
        s.edit("3D Template", None, |proj, _| {
            let floor = layer_mut(proj, self.cid, lid)?;
            set_static(floor, "transform/rotationX", KV::Scalar(90.0));
            floor.switches.locked = true;
            Ok(())
        })?;
        Ok(lid)
    }

    fn face_viewer(&self, s: &mut Session) -> Result<()> {
        if comp_of(s, self.cid)?.active_camera(self.span.start).is_some() {
            camera::add(s, self.cid, self.span.start)?;
        }
        Ok(())
    }

    fn look_down(&self, s: &mut Session) -> Result<LayerId> {
        let cam = camera::add(s, self.cid, self.span.start)?;
        let l = layer_of(s, self.cid, cam)?;
        let zoom = l.props.prop("cameraOptions/zoom").map_or(1000.0, |p| p.value.as_f64());
        let [x, y] = self.middle();
        self.put(s, cam, "transform/position", KV::Vec3([x, y - zoom * 0.2, -zoom * 0.98]))?;
        self.put(s, cam, "transform/poi", KV::Vec3([x, y, 0.0]))?;
        Ok(cam)
    }
}

fn balanced(words: &[&str], lines: usize) -> String {
    let total: usize = words.iter().map(|w| w.chars().count() + 1).sum();
    let mut out = String::new();
    let (mut seen, mut line) = (0, 1);
    for (i, word) in words.iter().enumerate() {
        let length = word.chars().count() + 1;
        if i > 0 {
            let next = line < lines && (seen + length / 2) * lines >= total * line;
            line += usize::from(next);
            out.push(if next { '\n' } else { ' ' });
        }
        out.push_str(word);
        seen += length;
    }
    out
}

fn wrapped(text: &str, room: [f64; 2]) -> String {
    let scale = |text: &str| {
        let widest = text.lines().map(|l| l.chars().count()).max().unwrap_or(1).max(1);
        (room[0] / (widest as f64 * LETTER_WIDTH)).min(room[1] / (text.lines().count().max(1) as f64 * LINE_HEIGHT)).min(1.0)
    };
    let words: Vec<&str> = text.split_whitespace().collect();
    if text.contains('\n') {
        return text.to_string();
    }
    (2..=words.len().min(MAX_TITLE_LINES)).map(|lines| balanced(&words, lines)).fold(text.to_string(), |best, next| {
        if scale(&next) > scale(&best) * WORTH_A_LINE { next } else { best }
    })
}

struct Built {
    main: LayerId,
    layers: Vec<LayerId>,
}

fn title(s: &mut Session, scene: &Scene, p: &Value) -> Result<Built> {
    let text = str_p(p, "text").map(str::trim).filter(|t| !t.is_empty()).unwrap_or("Dein Titel");
    let lid = scene.text(s, text, "3D-Titel", [scene.size[0] * TITLE_WIDTH, scene.size[1] * TITLE_HEIGHT])?;
    scene.finish(s, &[lid], "metal", [1.0, 0.78, 0.38])?;
    scene.light(s, "studio")?;
    scene.face_viewer(s)?;
    let reveal = scene.reveal();
    scene.turn(s, lid, &reveal, -80.0, 0.0, false)?;
    scene.appear(s, lid, &reveal)?;
    scene.sweep_reflections(s)?;
    Ok(Built { main: lid, layers: vec![lid] })
}

fn sample_bottle(s: &mut Session, scene: &Scene) -> Result<(LayerId, Vec<LayerId>, f64)> {
    let height = scene.unit() * 0.56;
    let radius = height * 0.22;
    let [x, y] = scene.middle();
    let y = y + height * 0.14;
    let body = scene.solid(s, json!({"kind": "cylinder", "name": "Produkt", "radius": radius, "height": height * 0.68, "segments": 96, "position": [x, y, 0.0], "castsShadows": "on"}))?;
    let mut parts = vec![body];
    for (name, kind, radius, tall, up) in [
        ("Produkt: Etikett", "cylinder", radius * 1.012, height * 0.3, 0.0),
        ("Produkt: Schulter", "cone", radius, height * 0.26, height * 0.47),
        ("Produkt: Deckel", "cylinder", radius * 0.42, height * 0.18, height * 0.52),
    ] {
        let part = scene.solid(s, json!({"kind": kind, "name": name, "radius": radius, "height": tall, "segments": 96, "position": [x, y - up, 0.0], "castsShadows": "on"}))?;
        parts.push(part);
    }
    let [lettering, star] = label_marks(s, scene, [x, y], radius)?;
    parts.extend([lettering, star]);
    s.execute("layer.setParent", json!({"comp": scene.cid.0, "layers": parts[1..].iter().map(|l| l.0).collect::<Vec<_>>(), "parent": body.0}))?;
    scene.finish(s, &[parts[0], parts[2], lettering], "plastic", [0.1, 0.32, 0.86])?;
    material::finish(s, scene.cid, &[parts[1]], "matte")?;
    material::finish(s, scene.cid, &[parts[3], star], "metal")?;
    let t = s.time_of(scene.cid);
    material::paint(s, scene.cid, parts[1], [0.96, 0.95, 0.92], t)?;
    material::paint(s, scene.cid, parts[3], [0.9, 0.9, 0.93], t)?;
    Ok((body, parts, y + height * 0.34))
}

fn label_marks(s: &mut Session, scene: &Scene, [x, y]: [f64; 2], radius: f64) -> Result<[LayerId; 2]> {
    let shape = Shape { depth: Some(radius * 0.3), bevel: Some(0), bevel_depth: None };
    let surface = radius * 0.92;
    let text = s.execute(
        "layer.newText",
        json!({"comp": scene.cid.0, "name": "Produkt: Schrift", "text": "L8", "size": radius * 0.8, "position": [x, y], "justify": "center", "font": TITLE_FONT, "style": TITLE_STYLE}),
    )?;
    let star = s.execute(
        "layer.newShape",
        json!({"comp": scene.cid.0, "name": "Produkt: Stern", "kind": "star", "size": [radius * 0.8, radius * 0.8], "position": [x, y], "fill": "#e6b450"}),
    )?;
    let marks = [layer_id(&text)?, layer_id(&star)?];
    for (lid, z) in marks.into_iter().zip([-surface, surface]) {
        ensure_solid(s, scene.cid, lid, &shape)?;
        scene.put(s, lid, "transform/position", KV::Vec3([x, y, z]))?;
    }
    Ok(marks)
}

fn product(s: &mut Session, scene: &Scene, p: &Value) -> Result<Built> {
    let picked = pick(s, scene.cid, p, |l| matches!(l, LayerSource::Model { .. }))?;
    let given = ["path", "item"].iter().any(|k| p.get(*k).is_some_and(|v| !v.is_null()));
    let (main, mut layers, floor) = if given || picked.is_some() {
        let lid = match picked.filter(|_| !given) {
            Some(lid) => lid,
            None => add_model(s, p, scene.cid)?.0,
        };
        if scene.material.is_some() {
            let finish = scene.material.as_deref().unwrap_or("plastic");
            material::finish(s, scene.cid, &[lid], finish)?;
        }
        if let Some(color) = scene.color {
            let t = s.time_of(scene.cid);
            material::paint(s, scene.cid, lid, color, t)?;
        }
        let [x, y] = scene.middle();
        centre_model(s, scene.cid, lid)?;
        scene.put(s, lid, "transform/position", KV::Vec3([x, y, 0.0]))?;
        (lid, vec![lid], y + model_half_height(s, scene.cid, lid)?)
    } else {
        sample_bottle(s, scene)?
    };
    layers.push(scene.shadow_floor(s, floor)?);
    scene.light(s, "studio")?;
    scene.look_down(s)?;
    scene.turn(s, main, &scene.span, 0.0, 360.0, true)?;
    Ok(Built { main, layers })
}

fn model_half_height(s: &Session, cid: ItemId, lid: LayerId) -> Result<f64> {
    let l = layer_of(s, cid, lid)?;
    let unit = l.props.prop("geometryOptions/unitScale").map_or(1.0, |p| p.value.as_f64());
    let scale = l.props.prop("transform/scale").map_or(100.0, |p| p.value.as_vec3()[1]) / 100.0;
    Ok(model_of(s, cid, lid)?.bounds().map_or(0.0, |(low, high)| (high[1] - low[1]) / 2.0 * unit * scale))
}

fn pick(s: &Session, cid: ItemId, p: &Value, fits: fn(&LayerSource) -> bool) -> Result<Option<LayerId>> {
    let comp = comp_of(s, cid)?;
    if let Some(v) = p.get("layer").filter(|v| !v.is_null()) {
        let id = resolve_layer(comp, v).ok_or_else(|| bad(CMD, format!("no layer {v}")))?;
        let l = layer_of(s, cid, id)?;
        return if fits(&l.source) { Ok(Some(id)) } else { Err(bad(CMD, format!("`{}` doesn't fit this template", l.name))) };
    }
    Ok(s.state.selected_layers.iter().copied().find(|id| comp.layer(*id).is_some_and(|l| fits(&l.source))))
}

fn sample_logo(s: &mut Session, scene: &Scene) -> Result<LayerId> {
    let side = scene.unit() * 0.5;
    let made = s.execute(
        "layer.newShape",
        json!({"comp": scene.cid.0, "name": "3D-Logo", "kind": "star", "size": [side, side], "position": scene.middle(), "fill": "#f2b83a"}),
    )?;
    layer_id(&made)
}

fn traced_logo(s: &mut Session, scene: &Scene, image: LayerId) -> Result<LayerId> {
    let trace = |s: &mut Session, channel: &str, invert: bool| {
        s.execute("layer.autoTrace", json!({"comp": scene.cid.0, "layer": image.0, "output": "shape", "channel": channel, "invert": invert, "tolerance": 0.6}))
    };
    let whole = |s: &Session, made: &Value| -> Result<bool> {
        let lid = layer_id(made)?;
        let (shape, frame) = with_ctx(s, scene.cid, |ctx| {
            let bounds = |id| ctx.comp.layer(id).and_then(|l| content_bounds(ctx, l));
            (bounds(lid), bounds(image))
        })?;
        let full = |b: [f64; 4], f: [f64; 4]| (0..4).all(|k| (b[k] - f[k]).abs() < 2.0);
        Ok(made["paths"] == 1 && shape.zip(frame).is_some_and(|(b, f)| full(b, f)))
    };
    let mut made = trace(s, "alpha", false)?;
    if whole(s, &made)? {
        let outline = layer_id(&made)?;
        s.edit("3D Template", None, |proj, _| {
            proj.comp_mut(scene.cid).ok_or(EngineError::NoComp)?.layers.retain(|l| l.id != outline);
            Ok(())
        })?;
        made = trace(s, "luminance", true)?;
        if whole(s, &made)? {
            return Err(bad(CMD, "no logo outline found in the image; use a logo with a transparent or plain light background"));
        }
    }
    let lid = layer_id(&made)?;
    s.execute("layer.setSwitch", json!({"comp": scene.cid.0, "layers": [image.0], "switch": "video", "value": false}))?;
    Ok(lid)
}

fn logo(s: &mut Session, scene: &Scene, p: &Value) -> Result<Built> {
    let picked = pick(s, scene.cid, p, |l| is_extrudable(l) || matches!(l, LayerSource::Footage { .. } | LayerSource::Comp { .. }))?;
    let lid = match picked {
        None => sample_logo(s, scene)?,
        Some(id) if is_extrudable(&layer_of(s, scene.cid, id)?.source) => id,
        Some(id) => traced_logo(s, scene, id)?,
    };
    ensure_solid(s, scene.cid, lid, &Shape::default())?;
    let own_colors = picked.is_some_and(|id| id == lid);
    if own_colors {
        material::finish(s, scene.cid, &[lid], scene.material.as_deref().unwrap_or("plastic"))?;
        if let Some(color) = scene.color {
            let t = s.time_of(scene.cid);
            material::paint(s, scene.cid, lid, color, t)?;
        }
    } else {
        scene.finish(s, &[lid], "metal", [1.0, 0.78, 0.38])?;
    }
    let bounds = with_ctx(s, scene.cid, |ctx| ctx.comp.layer(lid).and_then(|l| content_bounds(ctx, l)))?;
    if let Some(b) = bounds.filter(|b| b[2] > b[0] && b[3] > b[1]) {
        let fit = (scene.size[0] * LOGO_SHARE / (b[2] - b[0])).min(scene.size[1] * LOGO_SHARE / (b[3] - b[1])) * 100.0;
        scene.put(s, lid, "transform/scale", KV::Vec3([fit; 3]))?;
    }
    let [x, y] = scene.middle();
    scene.put(s, lid, "transform/position", KV::Vec3([x, y, 0.0]))?;
    scene.light(s, "studio")?;
    scene.face_viewer(s)?;
    let reveal = scene.reveal();
    scene.turn(s, lid, &reveal, -180.0, 0.0, false)?;
    scene.appear(s, lid, &reveal)?;
    scene.sweep_reflections(s)?;
    Ok(Built { main: lid, layers: vec![lid] })
}

fn flythrough(s: &mut Session, scene: &Scene, p: &Value) -> Result<Built> {
    let [x, y] = scene.middle();
    let unit = scene.unit();
    let text = str_p(p, "text").map(str::trim).filter(|t| !t.is_empty()).unwrap_or("Kamerafahrt");
    let main = scene.text(s, text, "3D-Titel", [scene.size[0] * TITLE_WIDTH, scene.size[1] * 0.3])?;
    scene.finish(s, &[main], "metal", [0.95, 0.95, 1.0])?;
    let depth = unit * 3.4;
    scene.put(s, main, "transform/position", KV::Vec3([x, y, depth]))?;
    let mut layers = vec![main];
    for (name, kind, material, color, at, turn) in [
        ("Kugel", "sphere", "metal", [0.86, 0.88, 0.95], [-0.34, 0.12, 0.1], 0.0),
        ("Würfel", "cube", "plastic", [0.93, 0.27, 0.24], [0.38, -0.16, 0.9], 32.0),
        ("Ring", "torus", "plastic", [0.16, 0.5, 0.95], [-0.4, -0.2, 1.8], 24.0),
        ("Glaskugel", "sphere", "glass", [0.93, 0.98, 1.0], [0.3, 0.18, 2.5], 0.0),
    ] {
        let side = unit * 0.24;
        let made = scene.solid(
            s,
            json!({"kind": kind, "name": name, "radius": side * 0.55, "tubeRadius": side * 0.2, "width": side, "height": side, "depth": side, "segments": 72, "rings": 40,
                "position": [x + at[0] * unit, y + at[1] * unit, at[2] * unit]}),
        )?;
        material::finish(s, scene.cid, &[made], material)?;
        let t = s.time_of(scene.cid);
        material::paint(s, scene.cid, made, color, t)?;
        scene.put(s, made, "transform/rotationX", KV::Scalar(turn))?;
        scene.put(s, made, "transform/rotationY", KV::Scalar(turn * 1.4))?;
        layers.push(made);
    }
    scene.light(s, "studio")?;
    let cam = camera::add(s, scene.cid, scene.span.start)?;
    let zoom = layer_of(s, scene.cid, cam)?.props.prop("cameraOptions/zoom").map_or(1000.0, |p| p.value.as_f64());
    let far = zoom.min(unit * 2.6);
    camera::fly(
        s,
        scene.cid,
        cam,
        &scene.span,
        &[
            (0.0, [x - unit * 0.55, y - unit * 0.3, -far], [x - unit * 0.2, y, unit * 0.2]),
            (0.45, [x + unit * 0.1, y - unit * 0.08, unit * 0.4], [x, y, unit * 1.9]),
            (0.95, [x, y, depth - zoom], [x, y, depth]),
        ],
    )?;
    camera::set_focus(s, scene.cid, Some(main), 18.0, scene.span.start)?;
    Ok(Built { main, layers })
}

pub(super) fn template(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    let name = str_p(p, "template").ok_or_else(|| bad(CMD, "missing `template` (title|product|logo|flythrough)"))?.to_ascii_lowercase();
    let build: fn(&mut Session, &Scene, &Value) -> Result<Built> = match name.as_str() {
        "title" => title,
        "product" => product,
        "logo" => logo,
        "flythrough" => flythrough,
        _ => return Err(bad(CMD, format!("template: title|product|logo|flythrough, not `{name}`"))),
    };
    let comp = comp_of(s, cid)?;
    let empty = comp.layers.is_empty();
    let scene = Scene {
        cid,
        span: span_p(s, p, cid, CMD)?,
        size: [comp.width as f64, comp.height as f64],
        color: color_p(p, "color"),
        material: str_p(p, "material").map(str::to_string),
        lighting: str_p(p, "lighting").map(str::to_string),
    };
    let built = grouped(s, "3D Template", |s| {
        let picked = s.state.selected_layers.clone();
        if b_p(p, "background").unwrap_or(empty) {
            scene.backdrop(s)?;
            s.state.selected_layers = picked;
        }
        let known: Vec<LayerId> = comp_of(s, cid)?.layers.iter().map(|l| l.id).collect();
        let built = build(s, &scene, p)?;
        s.edit("3D Template", None, |proj, _| {
            let layers = &mut proj.comp_mut(cid).ok_or(EngineError::NoComp)?.layers;
            layers.iter_mut().filter(|l| !known.contains(&l.id) && !l.is_light()).for_each(|l| l.in_point = scene.span.start);
            Ok(())
        })?;
        s.state.selected_layers = vec![built.main];
        Ok(built)
    })?;
    let camera = comp_of(s, cid)?.active_camera(scene.span.start).map(|l| l.id.0);
    Ok(json!({"template": name, "layer": built.main.0, "layers": built.layers.iter().map(|l| l.0).collect::<Vec<_>>(), "camera": camera, "end": scene.span.end.seconds()}))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn long_titles_break_into_balanced_lines_and_short_ones_stay_whole() {
        let room = [5.6, 2.1];
        assert_eq!(wrapped("Dein Titel", room), "Dein Titel");
        assert_eq!(wrapped("Sommerfest", room), "Sommerfest");
        assert_eq!(wrapped("Willkommen zum großen Sommerfest", room), "Willkommen zum\ngroßen Sommerfest");
        assert_eq!(wrapped("Oben\nunten und noch viel mehr Text", room), "Oben\nunten und noch viel mehr Text");
        let long = "Donaudampfschifffahrtsgesellschaft ".repeat(6);
        let lines = wrapped(long.trim(), room);
        assert!(lines.lines().count() >= 3, "{lines}");
        assert_eq!(lines.replace('\n', " "), long.trim());
    }
}
