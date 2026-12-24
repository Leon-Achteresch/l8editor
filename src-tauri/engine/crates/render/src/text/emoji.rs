use kurbo::{Affine, Point, Rect, Shape};
use l8engine_effects::Buf;
use l8engine_effects::util::Plane;
use l8engine_geom::{Mat3, vec2};
use l8engine_project::{Layer, LayerSource};
use l8engine_raster::Image;
use l8engine_text::emoji::{EmojiPart, Picture, clusters, picture};
use l8engine_text::fonts::{self, FaceId};

use super::{PlacedGlyph, blit, blurred, source_text, text_geom};
use crate::budget::out_of_time;
use crate::eval::EvalCtx;
use crate::styles::{grown, sdf};

#[derive(Clone, Debug)]
pub struct EmojiInk {
    pub face: FaceId,
    pub parts: Vec<EmojiPart>,
}

impl EmojiInk {
    pub(super) fn outline(&self) -> kurbo::BezPath {
        self.parts.iter().map(EmojiPart::reach).reduce(|all, part| all.union(part)).unwrap_or(Rect::ZERO).to_path(0.1)
    }
}

fn affine(m: &Mat3) -> Affine {
    let [[a, b, x], [c, d, y], _] = m.0;
    Affine::new([a, c, b, d, x, y])
}

fn widest_scale(m: Affine) -> f64 {
    let [a, b, c, d, ..] = m.as_coeffs();
    a.hypot(b).max(c.hypot(d))
}

fn sample(picture: &Picture, at: Point) -> [f32; 4] {
    let (x, y) = (at.x - 0.5, at.y - 0.5);
    let (left, top) = (x.floor(), y.floor());
    let (fx, fy) = ((x - left) as f32, (y - top) as f32);
    let (left, top) = (left as i64, top as i64);
    let pixel = |x: i64, y: i64| {
        let inside = x >= 0 && y >= 0 && x < i64::from(picture.width) && y < i64::from(picture.height);
        if inside { picture.premultiplied[(y * i64::from(picture.width) + x) as usize] } else { [0; 4] }
    };
    let corners = [
        (pixel(left, top), (1.0 - fx) * (1.0 - fy)),
        (pixel(left + 1, top), fx * (1.0 - fy)),
        (pixel(left, top + 1), (1.0 - fx) * fy),
        (pixel(left + 1, top + 1), fx * fy),
    ];
    std::array::from_fn(|channel| corners.iter().map(|(pixel, weight)| f32::from(pixel[channel]) * weight).sum::<f32>() / 255.0)
}

fn drawn(ink: &EmojiInk, m: &Mat3, rect: [i64; 4]) -> Image {
    let mut image = Image::new((rect[2] - rect[0]) as u32, (rect[3] - rect[1]) as u32);
    let to_patch = affine(&(Mat3::translate(vec2(-rect[0] as f64, -rect[1] as f64)) * *m));
    let em = f64::from(fonts::face(ink.face).units_per_em());
    for part in &ink.parts {
        if out_of_time() {
            break;
        }
        let to_patch = to_patch * part.to_char;
        if let Some(picture) = picture(ink.face, part.gid, em * widest_scale(to_patch)) {
            draw_over(&mut image, &picture, to_patch * picture.to_units);
        }
    }
    image
}

fn draw_over(image: &mut Image, picture: &Picture, to_patch: Affine) {
    if !to_patch.is_finite() || to_patch.determinant().abs() < 1e-9 {
        return;
    }
    let to_picture = to_patch.inverse();
    let offsets: &[(f64, f64)] = if widest_scale(to_picture) > 1.0 { &[(0.25, 0.25), (0.75, 0.25), (0.25, 0.75), (0.75, 0.75)] } else { &[(0.5, 0.5)] };
    let share = 1.0 / offsets.len() as f32;
    let size = Rect::new(0.0, 0.0, image.width.into(), image.height.into());
    let reach = to_patch.transform_rect_bbox(Rect::new(0.0, 0.0, picture.width.into(), picture.height.into())).inflate(1.0, 1.0).intersect(size);
    for y in reach.y0.floor() as u32..reach.y1.ceil() as u32 {
        for x in reach.x0.floor() as u32..reach.x1.ceil() as u32 {
            let mut color = [0.0; 4];
            for (dx, dy) in offsets {
                let taken = sample(picture, to_picture * Point::new(f64::from(x) + dx, f64::from(y) + dy));
                color = std::array::from_fn(|channel| color[channel] + taken[channel] * share);
            }
            let target = &mut image.data[(y * image.width + x) as usize];
            *target = std::array::from_fn(|channel| color[channel] + target[channel] * (1.0 - color[3]));
        }
    }
}

pub(super) fn raster(g: &PlacedGlyph, ink: &EmojiInk, stroke: bool, m: &Mat3, rect: [i64; 4]) -> Image {
    let mut image = drawn(ink, m, rect);
    let opacity = (g.xf.opacity / 100.0).clamp(0.0, 1.0) as f32;
    let fill = opacity * if g.apply_fill { g.fill[3] } else { 1.0 };
    if !stroke {
        image.scale_alpha(fill);
        return image;
    }
    let alpha = Plane::alpha(&image);
    let distance = sdf(&alpha);
    let reach = (g.stroke_width / 2.0 * m.mean_scale()) as f32;
    let [red, green, blue, strength] = g.stroke;
    for ((target, &distance), &covered) in image.data.iter_mut().zip(&distance.data).zip(&alpha.data) {
        let shape = grown(distance, reach);
        let ring = if fill >= 1.0 { shape } else { (shape - covered).max(0.0) };
        let a = ring * strength * opacity;
        *target = [red * a, green * a, blue * a, a];
    }
    image
}

pub(crate) fn cover(ctx: &EvalCtx, layer: &Layer, buf: &Buf) -> Option<Plane> {
    if !matches!(layer.source, LayerSource::Text) || clusters(&source_text(ctx, layer)?.text).is_empty() {
        return None;
    }
    let geom = text_geom(ctx, layer)?;
    let (width, height) = (i64::from(buf.img.width), i64::from(buf.img.height));
    let base = Mat3::translate(vec2(buf.offset[0], buf.offset[1])) * Mat3::scale(vec2(buf.scale, buf.scale));
    let mut image: Option<Image> = None;
    for g in &geom.glyphs {
        let Some(ink) = &g.emoji else { continue };
        let m = base * g.m2();
        let blur = g.xf.blur.map(|radius| radius * buf.scale);
        let pad = 2.0 + blur[0].max(blur[1]) * 1.5;
        let reach = affine(&m).transform_rect_bbox(ink.outline().bounding_box()).inflate(pad, pad);
        let rect =
            [(reach.x0.floor() as i64).max(0), (reach.y0.floor() as i64).max(0), (reach.x1.ceil() as i64).min(width), (reach.y1.ceil() as i64).min(height)];
        if rect[2] > rect[0] && rect[3] > rect[1] {
            let image = image.get_or_insert_with(|| Image::new(buf.img.width, buf.img.height));
            blit(image, &blurred(raster(g, ink, false, &m, rect), blur), [rect[0], rect[1]], l8engine_color::BlendMode::Normal);
        }
    }
    image.map(|image| Plane::alpha(&image))
}

#[cfg(test)]
mod tests;
