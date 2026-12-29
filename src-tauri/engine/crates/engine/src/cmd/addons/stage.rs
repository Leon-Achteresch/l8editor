use l8engine_keyframe::{Composer, Direction, Justify, Keyframe, ShapePath, TextDoc, Value as KV};
use l8engine_project::build::{self, Ids};
use l8engine_project::{Comp, Expression, ItemId, Layer, LayerId, LayerSource, MaskMode, MatteKind, Project, PropGroup, TrackMatte};
use l8engine_time::{FrameRate, Tick};
use serde_json::Value;

use super::super::layer_time::remap_prop;
use super::keys::{BACK, Curve, Key, OUT, SOFT, animate, key, sized};
use super::values::Values;

const SHADOW: &str = "ec.perspective.dropshadow";
const SHORT_SIDE: f64 = 1080.0;
const PORTRAIT: f64 = 1.5;
const LANDSCAPE: f64 = 0.7;
const LONGEST: f64 = 86_400.0;
const OVERSCAN: f64 = 8.0;
const WHITE_READS: f64 = 3.2;

pub type Handle = usize;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Area {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl Area {
    pub fn new(x: f64, y: f64, width: f64, height: f64) -> Area {
        Area { x, y, width, height }
    }
    pub fn center(self) -> [f64; 2] {
        [self.x + self.width / 2.0, self.y + self.height / 2.0]
    }
    pub fn right(self) -> f64 {
        self.x + self.width
    }
    pub fn bottom(self) -> f64 {
        self.y + self.height
    }
    pub fn grown(self, x: f64, y: f64) -> Area {
        Area { x: self.x - x, y: self.y - y, width: self.width + 2.0 * x, height: self.height + 2.0 * y }
    }
}

pub fn safe_area(width: f64, height: f64) -> Area {
    let shape = height / width.max(1.0);
    let [side, top, bottom] = if shape >= PORTRAIT {
        [0.11, 0.13, 0.2]
    } else if shape >= LANDSCAPE {
        [0.08, 0.08, 0.1]
    } else {
        [0.07, 0.08, 0.14]
    };
    Area::new(width * side, height * top, width * (1.0 - 2.0 * side), height * (1.0 - top - bottom))
}

#[derive(Clone, Debug)]
pub struct Entrance {
    pub layer: LayerId,
    pub preset: &'static str,
    pub options: Value,
}

pub struct Stage<'a> {
    pub project: &'a mut Project,
    pub width: f64,
    pub height: f64,
    pub rate: FrameRate,
    pub safe: Area,
    pub unit: f64,
    pub overlay: bool,
    pub whole: f64,
    pub notes: Vec<String>,
    pub entrances: Vec<Entrance>,
    comp: Comp,
    layers: Vec<Layer>,
}

pub struct Lettering<'a> {
    pub font: &'a str,
    pub size: f64,
    pub color: [f64; 4],
    pub justify: Justify,
    pub bold: bool,
}

impl<'a> Stage<'a> {
    pub fn new(project: &'a mut Project, size: [u32; 2], rate: FrameRate, overlay: bool) -> Stage<'a> {
        let [width, height] = size.map(f64::from);
        Stage {
            project,
            width,
            height,
            rate,
            safe: safe_area(width, height),
            unit: width.min(height) / SHORT_SIDE,
            overlay,
            whole: 0.0,
            notes: vec![],
            entrances: vec![],
            comp: Comp::new(size[0], size[1], rate, Tick::from_seconds_f64(LONGEST)),
            layers: vec![],
        }
    }

    pub fn px(&self, value: f64) -> f64 {
        value * self.unit
    }

    pub fn frame(&self) -> f64 {
        self.rate.frame_duration().seconds()
    }

    pub fn snap(&self, seconds: f64) -> f64 {
        self.tick(seconds).seconds()
    }

    fn tick(&self, seconds: f64) -> Tick {
        self.rate.snap_nearest(Tick::from_seconds_f64(seconds.clamp(0.0, LONGEST)))
    }

    fn ids(&mut self) -> Ids<'_> {
        Ids(&mut self.project.next_id)
    }

    fn push(&mut self, layer: Layer) -> Handle {
        self.layers.push(layer);
        self.layers.len() - 1
    }

    pub fn layer(&mut self, handle: Handle) -> Option<&mut Layer> {
        self.layers.get_mut(handle)
    }

    pub fn id(&self, handle: Handle) -> LayerId {
        self.layers.get(handle).map(|layer| layer.id).unwrap_or_default()
    }

    pub fn text(&mut self, name: &str, doc: TextDoc, at: [f64; 2]) -> Handle {
        let mut layer = build::layer(self.project, &self.comp, name, LayerSource::Text, (self.comp.width, self.comp.height), None);
        if let Some(property) = layer.props.prop_mut("text/sourceText") {
            property.value = KV::Text(Box::new(doc));
        }
        place(&mut layer, at);
        self.push(layer)
    }

    pub fn shape(&mut self, name: &str, groups: Vec<PropGroup>) -> Handle {
        let mut layer = build::layer(self.project, &self.comp, name, LayerSource::Shape, (self.comp.width, self.comp.height), None);
        if let Some(contents) = layer.props.sub_mut("contents") {
            contents.children.extend(groups.into_iter().map(Into::into));
        }
        place(&mut layer, [0.0, 0.0]);
        self.push(layer)
    }

    pub fn null(&mut self, name: &str, at: [f64; 2]) -> Handle {
        let mut layer = build::layer(self.project, &self.comp, name, LayerSource::Null, (self.comp.width, self.comp.height), None);
        if let Some(anchor) = layer.props.prop_mut("transform/anchor") {
            anchor.value = KV::Vec3([0.0; 3]);
        }
        place(&mut layer, at);
        self.push(layer)
    }

    fn placeholder(&mut self, name: &str, area: Area, radius: f64) -> Handle {
        let tint = PLACEHOLDERS[self.layers.len() % PLACEHOLDERS.len()];
        let side = area.width.min(area.height);
        let [x, y] = area.center();
        let (back, light) = (self.block("Fläche", area, radius, tint), mixed(tint, PAPER, 0.5));
        let sun = self.oval("Sonne", Area::new(x + side * 0.08, y - side * 0.24, side * 0.14, side * 0.14), light);
        let hills = [[-0.3, 0.2], [-0.08, -0.1], [0.06, 0.08], [0.14, 0.0], [0.3, 0.2]].map(|[dx, dy]| [x + side * dx, y + side * dy]);
        let hills = self.outline("Berge", ShapePath::polygon(&hills, true), light);
        let handle = self.shape(name, vec![sun, hills, back]);
        self.pivot(handle, [x, y]);
        handle
    }

    pub fn scale_of(&self, handle: Handle) -> f64 {
        self.layers.get(handle).and_then(|layer| layer.props.prop("transform/scale")).map_or(100.0, |property| property.value.as_vec3()[0])
    }

    pub fn picture(&mut self, name: &str, item: Option<ItemId>, area: Area, radius: f64) -> Handle {
        let Some(item) = item else { return self.placeholder(name, area, radius) };
        let source = if self.project.comp(item).is_some() { LayerSource::Comp { item } } else { LayerSource::Footage { item } };
        let (width, height) = self.project.item(item).and_then(l8engine_project::Item::dimensions).unwrap_or((1, 1));
        let moving = self.project.item(item).and_then(l8engine_project::Item::duration).filter(|length| *length > Tick::ZERO);
        let mut layer = build::layer(self.project, &self.comp, name, source, (width, height), None);
        let [width, height] = [width, height].map(|side| f64::from(side.max(1)));
        let scale = (area.width / width).max(area.height / height);
        layer.name = name.into();
        layer.switches.audio = false;
        if let Some(length) = moving {
            layer.out_point = self.rate.snap_nearest(length).max(self.rate.frame_duration());
        }
        place(&mut layer, area.center());
        if let Some(property) = layer.props.prop_mut("transform/scale") {
            property.value = KV::Vec3([scale * 100.0, scale * 100.0, 100.0]);
        }
        let shown = [area.width / scale, area.height / scale];
        if radius > 0.0 || shown[0] < width - 0.5 || shown[1] < height - 0.5 {
            let path = rounded([width / 2.0, height / 2.0], shown, radius / scale);
            let mask = build::mask(&mut self.ids(), "Ausschnitt", path, MaskMode::Add, build::MASK_COLORS[0]);
            if let Some(masks) = layer.props.sub_mut("masks") {
                masks.children.push(mask.into());
            }
        }
        self.push(layer)
    }

    pub fn play(&mut self, handle: Handle, from: f64) {
        let from = self.tick(from);
        let Some(length) = self.layers.get(handle).and_then(|layer| self.project.item(layer.source.item()?)?.duration()).filter(|length| *length > Tick::ZERO)
        else {
            return;
        };
        let mut remap = remap_prop(&mut self.ids());
        remap.keys = [Tick::ZERO, length].map(|at| Keyframe::new(from + at, KV::Scalar(at.seconds()))).to_vec();
        if let Some(layer) = self.layers.get_mut(handle) {
            layer.props.children.insert(0, remap.into());
            layer.out_point = Tick::from_seconds_f64(LONGEST);
        }
    }

    pub fn block(&mut self, name: &str, area: Area, radius: f64, color: [f64; 4]) -> PropGroup {
        let mut ids = self.ids();
        let path = build::shape_rect(&mut ids, [area.width, area.height], area.center(), radius.min(area.width / 2.0).min(area.height / 2.0).max(0.0));
        let fill = build::shape_fill(&mut ids, color);
        build::shape_group(&mut ids, name, vec![path, fill])
    }

    pub fn frame_line(&mut self, name: &str, area: Area, radius: f64, color: [f64; 4], width: f64) -> PropGroup {
        let mut ids = self.ids();
        let path = build::shape_rect(&mut ids, [area.width, area.height], area.center(), radius);
        let stroke = build::shape_stroke(&mut ids, color, width);
        build::shape_group(&mut ids, name, vec![path, stroke])
    }

    pub fn oval(&mut self, name: &str, area: Area, color: [f64; 4]) -> PropGroup {
        let mut ids = self.ids();
        let path = build::shape_ellipse(&mut ids, [area.width, area.height], area.center());
        let fill = build::shape_fill(&mut ids, color);
        build::shape_group(&mut ids, name, vec![path, fill])
    }

    pub fn oval_line(&mut self, name: &str, area: Area, color: [f64; 4], width: f64) -> PropGroup {
        let mut ids = self.ids();
        let path = build::shape_ellipse(&mut ids, [area.width, area.height], area.center());
        let mut stroke = build::shape_stroke(&mut ids, color, width);
        if let Some(cap) = stroke.get_mut("cap") {
            cap.value = KV::Enum(1);
        }
        build::shape_group(&mut ids, name, vec![path, stroke])
    }

    pub fn outline(&mut self, name: &str, path: ShapePath, color: [f64; 4]) -> PropGroup {
        let mut ids = self.ids();
        let path = build::shape_path(&mut ids, path);
        let fill = build::shape_fill(&mut ids, color);
        build::shape_group(&mut ids, name, vec![path, fill])
    }

    pub fn trim(&mut self, end: f64) -> PropGroup {
        build::shape_trim(&mut self.ids(), 0.0, end, 0.0)
    }

    pub fn show(&mut self, handle: Handle, from: f64, to: f64) {
        let (start, end, frame) = (self.tick(from), self.tick(to), self.rate.frame_duration());
        if let Some(layer) = self.layers.get_mut(handle) {
            layer.in_point = start;
            layer.out_point = end.max(start + frame);
        }
    }

    pub fn keys(&mut self, handle: Handle, path: &str, keys: &[Key]) {
        let rate = self.rate;
        if let Some(property) = self.layers.get_mut(handle).and_then(|layer| layer.props.prop_mut(path)) {
            animate(property, keys, rate);
        }
    }

    pub fn set(&mut self, handle: Handle, path: &str, value: &[f64]) {
        if let Some(property) = self.layers.get_mut(handle).and_then(|layer| layer.props.prop_mut(path)) {
            property.value = sized(&property.value, value);
        }
    }

    fn opacity(&self, handle: Handle) -> f64 {
        self.layers
            .get(handle)
            .and_then(|layer| layer.props.prop("transform/opacity"))
            .map_or(100.0, |property| property.keys.last().map_or(&property.value, |key| &key.value).as_f64())
    }

    pub fn fade_in(&mut self, handle: Handle, from: f64, seconds: f64) {
        let full = self.opacity(handle);
        self.fade(handle, &[key(from, &[0.0], SOFT), key(from + seconds, &[full], Curve::Linear)]);
    }

    pub fn fade_out(&mut self, handle: Handle, end: f64, seconds: f64) {
        let (full, last) = (self.opacity(handle), end - self.frame());
        self.fade(handle, &[key((last - seconds).max(0.0), &[full], SOFT), key(last, &[0.0], Curve::Linear)]);
    }

    fn fade(&mut self, handle: Handle, keys: &[Key]) {
        let rate = self.rate;
        if let Some(property) = self.layers.get_mut(handle).and_then(|layer| layer.props.prop_mut("transform/opacity")) {
            let mut earlier = std::mem::take(&mut property.keys);
            animate(property, keys, rate);
            earlier.append(&mut property.keys);
            earlier.sort_by_key(|key| key.time);
            earlier.dedup_by_key(|key| key.time);
            property.keys = earlier;
        }
    }

    pub fn parent(&mut self, child: Handle, parent: Handle) {
        let id = self.id(parent);
        if let Some(layer) = self.layers.get_mut(child) {
            layer.parent = Some(id);
        }
    }

    pub fn pivot(&mut self, handle: Handle, point: [f64; 2]) {
        let Some(transform) = self.layers.get_mut(handle).and_then(Layer::transform_mut) else { return };
        let [anchor, position] = ["anchor", "position"].map(|name| transform.get(name).map_or([0.0; 3], |property| property.value.as_vec3()));
        for (name, value) in
            [("anchor", [anchor[0] + point[0] - position[0], anchor[1] + point[1] - position[1], 0.0]), ("position", [point[0], point[1], 0.0])]
        {
            if let Some(property) = transform.get_mut(name) {
                property.value = KV::Vec3(value);
            }
        }
    }

    pub fn gather(&mut self, name: &str, parts: &[Handle], point: [f64; 2]) -> Handle {
        let null = self.null(name, point);
        for part in parts {
            if let Some(position) = self.layers.get_mut(*part).and_then(|layer| layer.props.prop_mut("transform/position")) {
                for value in std::iter::once(&mut position.value).chain(position.keys.iter_mut().map(|key| &mut key.value)) {
                    let [x, y, z] = value.as_vec3();
                    *value = KV::Vec3([x - point[0], y - point[1], z]);
                }
            }
            self.parent(*part, null);
        }
        null
    }

    pub fn arrive(&mut self, style: &str, null: Handle, parts: &[Handle], point: [f64; 2], at: f64) {
        match style {
            "slide" => {
                let away = self.width - self.safe.x * 0.5;
                self.keys(null, "transform/position", &[key(at, &[point[0] + away, point[1]], OUT), key(at + 0.7, &point, Curve::Linear)]);
            }
            "fade" => {}
            _ => self.keys(null, "transform/scale", &[key(at, &[72.0, 72.0], BACK), key(at + 0.42, &[100.0, 100.0], Curve::Linear)]),
        }
        for part in parts {
            self.fade_in(*part, at, if style == "fade" { 0.5 } else { 0.14 });
        }
    }

    pub fn grow_bar(&mut self, handle: Handle, area: Area, share: f64, from: f64, to: f64, curve: Curve) {
        let least = area.height.min(area.width);
        let width = (area.width * share).max(if share > 0.0 { least } else { 0.0 });
        let (first, last) = (Area { width: 0.0, ..area }, Area { width, ..area });
        let mut put = |path: &str, start: [f64; 2], end: [f64; 2]| {
            self.keys(handle, &format!("contents/group/contents/rect/{path}"), &[key(from, &start, curve), key(to, &end, Curve::Linear)]);
        };
        put("size", [first.width, first.height], [last.width, last.height]);
        put("position", first.center(), last.center());
    }

    pub fn expression(&mut self, handle: Handle, path: &str, text: &str) {
        if let Some(property) = self.layers.get_mut(handle).and_then(|layer| layer.props.prop_mut(path)) {
            property.expr = Some(Expression { text: text.into(), enabled: true });
        }
    }

    pub fn blur_motion(&mut self, handle: Handle) {
        if let Some(layer) = self.layers.get_mut(handle) {
            layer.switches.motion_blur = true;
        }
    }

    pub fn matte(&mut self, handle: Handle, matte: Handle, kind: MatteKind) {
        let id = self.id(matte);
        if let Some(layer) = self.layers.get_mut(handle) {
            layer.track_matte = Some(TrackMatte { layer: id, kind });
        }
        if let Some(layer) = self.layers.get_mut(matte) {
            layer.switches.video = false;
        }
    }

    pub fn enter(&mut self, handle: Handle, preset: &'static str, options: Value) {
        self.entrances.push(Entrance { layer: self.id(handle), preset, options });
    }

    pub fn shadow(&mut self, handle: Handle, strength: f64) {
        let Some(spec) = l8engine_effects::find(SHADOW) else { return };
        let (size, unit) = ([self.width, self.height], self.unit);
        let mut effect = l8engine_effects::instantiate(spec, &mut Ids(&mut self.project.next_id), "Schatten", size);
        for (name, value) in [("opacity", strength), ("distance", 4.0 * unit), ("softness", 26.0 * unit), ("direction", 180.0)] {
            if let Some(property) = effect.get_mut(name) {
                property.value = sized(&property.value, &[value]);
            }
        }
        if let Some(effects) = self.layers.get_mut(handle).and_then(|layer| layer.props.sub_mut("effects")) {
            effects.children.push(effect.into());
        }
    }

    pub fn lettering<'v>(&self, values: &'v Values, size: f64) -> Lettering<'v> {
        let color = if values.has("textColor") { values.color("textColor") } else { [1.0; 4] };
        Lettering { font: values.text("font"), size, color, justify: Justify::Center, bold: true }
    }

    pub fn backing<'v>(&self, values: &'v Values) -> &'v str {
        if self.overlay { values.text("backing") } else { "none" }
    }

    pub fn backdrop(&mut self, values: &Values) {
        if self.overlay || !values.has("background") {
            return;
        }
        self.fill("Hintergrund", values.color("background"));
    }

    pub fn fill(&mut self, name: &str, color: [f64; 4]) -> Handle {
        let area = Area::new(0.0, 0.0, self.width, self.height).grown(OVERSCAN, OVERSCAN);
        let block = self.block("Fläche", area, 0.0, color);
        self.shape(name, vec![block])
    }

    pub fn finish(self, seconds: f64, background: [f64; 4]) -> Comp {
        let duration = self.tick(seconds).max(self.rate.frame_duration());
        let Stage { mut comp, layers, .. } = self;
        let mut stack: Vec<Layer> = layers;
        for layer in &mut stack {
            layer.out_point = layer.out_point.min(duration).max(layer.in_point + comp.frame_rate.frame_duration());
        }
        stack.reverse();
        comp.duration = duration;
        comp.work_area = (Tick::ZERO, duration);
        comp.background = [background[0] as f32, background[1] as f32, background[2] as f32];
        for layer in stack {
            comp.layers.push(layer);
        }
        comp
    }
}

fn place(layer: &mut Layer, at: [f64; 2]) {
    if let Some(position) = layer.props.prop_mut("transform/position") {
        position.value = KV::Vec3([at[0], at[1], 0.0]);
    }
}

pub fn rounded(center: [f64; 2], size: [f64; 2], radius: f64) -> ShapePath {
    let [width, height] = size;
    let radius = radius.min(width / 2.0).min(height / 2.0);
    if radius <= 0.0 {
        return ShapePath::rect(center, width, height);
    }
    let [left, top, right, bottom] = [center[0] - width / 2.0, center[1] - height / 2.0, center[0] + width / 2.0, center[1] + height / 2.0];
    let bend = radius * 0.552_284_75;
    let corners = [
        ([left, top + radius], [0.0, 0.0], [0.0, -bend]),
        ([left + radius, top], [-bend, 0.0], [0.0, 0.0]),
        ([right - radius, top], [0.0, 0.0], [bend, 0.0]),
        ([right, top + radius], [0.0, -bend], [0.0, 0.0]),
        ([right, bottom - radius], [0.0, 0.0], [0.0, bend]),
        ([right - radius, bottom], [bend, 0.0], [0.0, 0.0]),
        ([left + radius, bottom], [0.0, 0.0], [-bend, 0.0]),
        ([left, bottom - radius], [0.0, bend], [0.0, 0.0]),
    ];
    let points: Vec<[f64; 2]> = corners.iter().map(|corner| corner.0).collect();
    let mut path = ShapePath::polygon(&points, true);
    path.in_tangents = corners.iter().map(|corner| corner.1).collect();
    path.out_tangents = corners.iter().map(|corner| corner.2).collect();
    path
}

pub fn runs_right_to_left(text: &str) -> bool {
    text.chars().find(|c| c.is_alphabetic()).is_some_and(|c| matches!(c as u32, 0x0590..=0x08FF | 0xFB1D..=0xFDFF | 0xFE70..=0xFEFF))
}

impl Lettering<'_> {
    pub fn doc(&self, text: &str) -> TextDoc {
        let [red, green, blue, alpha] = self.color.map(|v| v as f32);
        TextDoc {
            text: text.into(),
            font: if self.font.trim().is_empty() { "Inter".into() } else { self.font.into() },
            style: if self.bold { "Bold".into() } else { "Regular".into() },
            size: self.size,
            fill: [red, green, blue, alpha],
            justify: self.justify,
            leading: Some(self.size * 1.25),
            composer: Composer::SingleLine,
            direction: if runs_right_to_left(text) { Direction::Rtl } else { Direction::Ltr },
            ..Default::default()
        }
    }

    pub fn boxed(&self, text: &str, width: f64, height: f64) -> TextDoc {
        TextDoc { box_size: Some([width, height]), box_pos: [-width / 2.0, -height / 2.0], ..self.doc(text) }
    }
}

pub fn luminance(color: [f64; 4]) -> f64 {
    let linear = |v: f64| if v <= 0.040_45 { v / 12.92 } else { ((v + 0.055) / 1.055).powf(2.4) };
    0.2126 * linear(color[0]) + 0.7152 * linear(color[1]) + 0.0722 * linear(color[2])
}

pub fn contrast(a: [f64; 4], b: [f64; 4]) -> f64 {
    let (a, b) = (luminance(a), luminance(b));
    (a.max(b) + 0.05) / (a.min(b) + 0.05)
}

const PLACEHOLDERS: [[f64; 4]; 3] = [[0.36, 0.42, 0.62, 1.0], [0.62, 0.4, 0.45, 1.0], [0.32, 0.52, 0.48, 1.0]];
pub const INK: [f64; 4] = [0.07, 0.07, 0.1, 1.0];
pub const PAPER: [f64; 4] = [1.0, 1.0, 1.0, 1.0];

pub fn readable_on(color: [f64; 4]) -> [f64; 4] {
    if contrast(color, PAPER) >= WHITE_READS { PAPER } else { INK }
}

pub fn mixed(a: [f64; 4], b: [f64; 4], share: f64) -> [f64; 4] {
    [0, 1, 2, 3].map(|i| a[i] + (b[i] - a[i]) * share)
}
