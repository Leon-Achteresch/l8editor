use std::cell::OnceCell;
use std::rc::Rc;
use std::sync::Arc;

use kurbo::{Affine, BezPath, PathEl, Rect, Shape};
use l8engine_raster::patience::out_of_time;
use skrifa::color::{Brush, ColorPainter, ColorStop, CompositeMode, Extend, Transform as FontTransform};
use skrifa::raw::types::BoundingBox;
use skrifa::{GlyphId, MetadataProvider};
use tiny_skia::{
    BlendMode, Color, FillRule, GradientStop, LinearGradient, Mask, Paint, Path, PathBuilder, Pixmap, PixmapPaint, Point, RadialGradient, Shader, SpreadMode,
    SweepGradient, Transform,
};

use crate::fonts::Face;

const TEXT_COLOR_INDEX: u16 = 0xFFFF;

fn affine_of(t: FontTransform) -> Affine {
    Affine::new([t.xx, t.yx, t.xy, t.yy, t.dx, t.dy].map(f64::from))
}

fn box_path(b: BoundingBox<f32>) -> BezPath {
    Rect::new(b.x_min.into(), b.y_min.into(), b.x_max.into(), b.y_max.into()).to_path(0.1)
}

struct Space {
    face: Arc<Face>,
    transforms: Vec<Affine>,
}

impl Space {
    fn current(&self) -> Affine {
        self.transforms.last().copied().unwrap_or_default()
    }

    fn push(&mut self, transform: FontTransform) {
        self.transforms.push(self.current() * affine_of(transform));
    }

    fn glyph(&self, glyph: GlyphId) -> BezPath {
        crate::outline_of(&self.face, glyph.to_u32()).map_or_else(BezPath::new, |path| self.current() * (*path).clone())
    }
}

pub struct Extent {
    space: Space,
    clips: Vec<Option<Rect>>,
    pub painted: Option<Rect>,
}

impl Extent {
    pub fn new(face: Arc<Face>) -> Extent {
        Extent { space: Space { face, transforms: vec![] }, clips: vec![], painted: None }
    }

    fn clip(&mut self, path: &BezPath) {
        let bounds = (!path.elements().is_empty()).then(|| path.bounding_box());
        let within = match self.clips.last() {
            Some(outer) => outer.zip(bounds).map(|(outer, own)| outer.intersect(own)).filter(|shared| shared.area() > 0.0),
            None => bounds,
        };
        self.clips.push(within);
    }
}

impl ColorPainter for Extent {
    fn push_transform(&mut self, transform: FontTransform) {
        self.space.push(transform);
    }

    fn pop_transform(&mut self) {
        self.space.transforms.pop();
    }

    fn push_clip_glyph(&mut self, glyph: GlyphId) {
        self.clip(&self.space.glyph(glyph));
    }

    fn push_clip_box(&mut self, clip: BoundingBox<f32>) {
        self.clip(&(self.space.current() * box_path(clip)));
    }

    fn pop_clip(&mut self) {
        self.clips.pop();
    }

    fn fill(&mut self, _: Brush<'_>) {
        if let Some(Some(clip)) = self.clips.last() {
            self.painted = Some(self.painted.map_or(*clip, |painted| painted.union(*clip)));
        }
    }

    fn push_layer(&mut self, _: CompositeMode) {}
}

struct Clip {
    path: Option<Path>,
    outer: Option<Rc<Clip>>,
    covered: OnceCell<Option<Mask>>,
}

impl Clip {
    fn mask(&self, width: u32, height: u32) -> Option<&Mask> {
        self.covered
            .get_or_init(|| {
                let mut mask = match self.outer.as_ref().and_then(|outer| outer.mask(width, height)) {
                    Some(outer) => outer.clone(),
                    None => {
                        let mut open = Mask::new(width, height)?;
                        open.data_mut().fill(u8::MAX);
                        open
                    }
                };
                match &self.path {
                    Some(path) => mask.intersect_path(path, FillRule::Winding, true, Transform::identity()),
                    None => mask.clear(),
                }
                Some(mask)
            })
            .as_ref()
    }
}

pub struct Canvas {
    space: Space,
    palette: Vec<Color>,
    clips: Vec<Rc<Clip>>,
    layers: Vec<Pixmap>,
}

impl Canvas {
    pub fn new(face: Arc<Face>, width: u32, height: u32, to_pixels: Affine) -> Option<Canvas> {
        let palettes = face.font()?.color_palettes();
        let colors = palettes.get(0).map(|palette| palette.colors().iter().map(|c| Color::from_rgba8(c.red, c.green, c.blue, c.alpha)).collect());
        let palette = colors.unwrap_or_default();
        Some(Canvas { space: Space { face, transforms: vec![to_pixels] }, palette, clips: vec![], layers: vec![Pixmap::new(width, height)?] })
    }

    pub fn finish(mut self) -> Option<Pixmap> {
        while self.layers.len() > 1 {
            self.pop_layer_with_mode(CompositeMode::SrcOver);
        }
        self.layers.pop().filter(|_| !out_of_time())
    }

    fn size(&self) -> (u32, u32) {
        self.layers.last().map_or((0, 0), |layer| (layer.width(), layer.height()))
    }

    fn clip(&mut self, path: &BezPath) {
        self.clips.push(Rc::new(Clip { path: skia_path(path), outer: self.clips.last().cloned(), covered: OnceCell::new() }));
    }

    fn color(&self, index: u16, alpha: f32) -> Color {
        let mut color = if index == TEXT_COLOR_INDEX { Color::BLACK } else { self.palette.get(usize::from(index)).copied().unwrap_or(Color::BLACK) };
        color.apply_opacity(alpha.clamp(0.0, 1.0));
        color
    }

    fn shader(&self, brush: &Brush<'_>) -> Shader<'static> {
        let transform = skia_transform(self.space.current());
        let point = |p: skrifa::raw::types::Point<f32>| Point::from_xy(p.x, p.y);
        let stops = |stops: &[ColorStop]| stops.iter().map(|s| GradientStop::new(s.offset, self.color(s.palette_index, s.alpha))).collect::<Vec<_>>();
        let (gradient, stops) = match brush {
            Brush::Solid { palette_index, alpha } => return Shader::SolidColor(self.color(*palette_index, *alpha)),
            Brush::LinearGradient { p0, p1, color_stops, extend } => {
                (LinearGradient::new(point(*p0), point(*p1), stops(color_stops), spread(*extend), transform), color_stops)
            }
            Brush::RadialGradient { c0, r0, c1, r1, color_stops, extend } => {
                (RadialGradient::new(point(*c0), *r0, point(*c1), *r1, stops(color_stops), spread(*extend), transform), color_stops)
            }
            Brush::SweepGradient { c0, start_angle, end_angle, color_stops, extend } => {
                let downwards = transform.pre_scale(1.0, -1.0);
                (SweepGradient::new(Point::from_xy(c0.x, -c0.y), *start_angle, *end_angle, stops(color_stops), spread(*extend), downwards), color_stops)
            }
        };
        let last = stops.last().map_or(Color::TRANSPARENT, |stop| self.color(stop.palette_index, stop.alpha));
        gradient.unwrap_or(Shader::SolidColor(last))
    }
}

impl ColorPainter for Canvas {
    fn push_transform(&mut self, transform: FontTransform) {
        self.space.push(transform);
    }

    fn pop_transform(&mut self) {
        if self.space.transforms.len() > 1 {
            self.space.transforms.pop();
        }
    }

    fn push_clip_glyph(&mut self, glyph: GlyphId) {
        let path = if out_of_time() { BezPath::new() } else { self.space.glyph(glyph) };
        self.clip(&path);
    }

    fn push_clip_box(&mut self, clip: BoundingBox<f32>) {
        let path = self.space.current() * box_path(clip);
        self.clip(&path);
    }

    fn pop_clip(&mut self) {
        self.clips.pop();
    }

    fn fill(&mut self, brush: Brush<'_>) {
        if out_of_time() {
            return;
        }
        let (width, height) = self.size();
        let paint = Paint { shader: self.shader(&brush), anti_alias: true, ..Paint::default() };
        let clip = self.clips.last().cloned();
        let everything = tiny_skia::Rect::from_xywh(0.0, 0.0, width as f32, height as f32).map(PathBuilder::from_rect);
        let (path, outer) = match &clip {
            Some(clip) => (clip.path.as_ref(), clip.outer.as_ref()),
            None => (everything.as_ref(), None),
        };
        if let (Some(layer), Some(path)) = (self.layers.last_mut(), path) {
            layer.fill_path(path, &paint, FillRule::Winding, Transform::identity(), outer.and_then(|outer| outer.mask(width, height)));
        }
    }

    fn push_layer(&mut self, _: CompositeMode) {
        let (width, height) = self.size();
        if let Some(layer) = Pixmap::new(width, height) {
            self.layers.push(layer);
        }
    }

    fn pop_layer_with_mode(&mut self, mode: CompositeMode) {
        let (width, height) = self.size();
        if self.layers.len() < 2 {
            return;
        }
        let clip = self.clips.last().cloned();
        if let (Some(top), Some(below), false) = (self.layers.pop(), self.layers.last_mut(), out_of_time()) {
            let paint = PixmapPaint { blend_mode: blend_mode(mode), ..PixmapPaint::default() };
            below.draw_pixmap(0, 0, top.as_ref(), &paint, Transform::identity(), clip.as_ref().and_then(|clip| clip.mask(width, height)));
        }
    }
}

fn skia_transform(a: Affine) -> Transform {
    let [sx, ky, kx, sy, tx, ty] = a.as_coeffs().map(|v| v as f32);
    Transform::from_row(sx, ky, kx, sy, tx, ty)
}

fn skia_path(path: &BezPath) -> Option<Path> {
    let mut out = PathBuilder::new();
    for element in path.elements() {
        match *element {
            PathEl::MoveTo(p) => out.move_to(p.x as f32, p.y as f32),
            PathEl::LineTo(p) => out.line_to(p.x as f32, p.y as f32),
            PathEl::QuadTo(a, p) => out.quad_to(a.x as f32, a.y as f32, p.x as f32, p.y as f32),
            PathEl::CurveTo(a, b, p) => out.cubic_to(a.x as f32, a.y as f32, b.x as f32, b.y as f32, p.x as f32, p.y as f32),
            PathEl::ClosePath => out.close(),
        }
    }
    out.finish()
}

fn spread(extend: Extend) -> SpreadMode {
    match extend {
        Extend::Repeat => SpreadMode::Repeat,
        Extend::Reflect => SpreadMode::Reflect,
        _ => SpreadMode::Pad,
    }
}

fn blend_mode(mode: CompositeMode) -> BlendMode {
    match mode {
        CompositeMode::Clear => BlendMode::Clear,
        CompositeMode::Src => BlendMode::Source,
        CompositeMode::Dest => BlendMode::Destination,
        CompositeMode::DestOver => BlendMode::DestinationOver,
        CompositeMode::SrcIn => BlendMode::SourceIn,
        CompositeMode::DestIn => BlendMode::DestinationIn,
        CompositeMode::SrcOut => BlendMode::SourceOut,
        CompositeMode::DestOut => BlendMode::DestinationOut,
        CompositeMode::SrcAtop => BlendMode::SourceAtop,
        CompositeMode::DestAtop => BlendMode::DestinationAtop,
        CompositeMode::Xor => BlendMode::Xor,
        CompositeMode::Plus => BlendMode::Plus,
        CompositeMode::Screen => BlendMode::Screen,
        CompositeMode::Overlay => BlendMode::Overlay,
        CompositeMode::Darken => BlendMode::Darken,
        CompositeMode::Lighten => BlendMode::Lighten,
        CompositeMode::ColorDodge => BlendMode::ColorDodge,
        CompositeMode::ColorBurn => BlendMode::ColorBurn,
        CompositeMode::HardLight => BlendMode::HardLight,
        CompositeMode::SoftLight => BlendMode::SoftLight,
        CompositeMode::Difference => BlendMode::Difference,
        CompositeMode::Exclusion => BlendMode::Exclusion,
        CompositeMode::Multiply => BlendMode::Multiply,
        CompositeMode::HslHue => BlendMode::Hue,
        CompositeMode::HslSaturation => BlendMode::Saturation,
        CompositeMode::HslColor => BlendMode::Color,
        CompositeMode::HslLuminosity => BlendMode::Luminosity,
        _ => BlendMode::SourceOver,
    }
}
