use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock, PoisonError};

use kurbo::{Affine, Point, Rect};
use l8engine_raster::patience::out_of_time;
use skrifa::bitmap::{BitmapData, BitmapGlyph, Origin};
use skrifa::instance::LocationRef;
use skrifa::raw::TableProvider;
use skrifa::{FontRef, GlyphId, MetadataProvider, Tag};

use super::cost::steps;
use super::paint::{Canvas, Extent};
use crate::fonts::{self, Face, FaceId, MOST_STRIKES, bitmaps};
use crate::outlines::apart_from_text;

const SMALLEST_EM: u32 = 16;
const LARGEST_EM: u32 = 2048;
const LARGEST_REACH_EM: f64 = 3.0;
const KEPT_BYTES: usize = 64 << 20;
const LARGEST_BITMAP_SIDE: u32 = 1024;
const LARGEST_PIXELS: f64 = 8e6;
const LARGEST_WORK: f64 = 8e9;
const APPLE_FAMILY: &str = "Apple Color Emoji";
const APPLE_DROP_EM: f64 = 0.125;

pub struct Picture {
    pub width: u32,
    pub height: u32,
    pub premultiplied: Vec<[u8; 4]>,
    pub to_units: Affine,
}

impl Picture {
    fn halved(&self) -> Picture {
        let (width, height) = (self.width.div_ceil(2), self.height.div_ceil(2));
        let at = |x: u32, y: u32| {
            let inside = x < self.width && y < self.height;
            if inside { self.premultiplied[(y * self.width + x) as usize] } else { [0; 4] }
        };
        let average = |x: u32, y: u32| {
            let four = [at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)];
            std::array::from_fn(|channel| ((four.iter().map(|pixel| u32::from(pixel[channel])).sum::<u32>() + 2) / 4) as u8)
        };
        let premultiplied = (0..height).flat_map(|y| (0..width).map(move |x| (x, y))).map(|(x, y)| average(x * 2, y * 2)).collect();
        Picture { width, height, premultiplied, to_units: self.to_units * Affine::scale(2.0) }
    }
}

type Shared<K, V> = OnceLock<Mutex<HashMap<K, Option<V>>>>;

pub fn bounds(face: FaceId, gid: u32) -> Option<Rect> {
    static KNOWN: Shared<(u64, u32), Rect> = OnceLock::new();
    let face = Some(fonts::face(face)).filter(|face| face.is_installed())?;
    let key = (face.serial, gid);
    let known = KNOWN.get_or_init(Default::default);
    if let Some(bounds) = known.lock().unwrap_or_else(PoisonError::into_inner).get(&key) {
        return *bounds;
    }
    let found = apart_from_text(|| measured(&face, gid)).filter(|bounds| bounds.is_finite() && bounds.area() > 0.0);
    known.lock().unwrap_or_else(PoisonError::into_inner).insert(key, found);
    found
}

fn measured(face: &Arc<Face>, gid: u32) -> Option<Rect> {
    let font = face.font()?;
    if let Some(glyph) = font.color_glyphs().get(GlyphId::new(gid)) {
        steps(&font, GlyphId::new(gid))?;
        let mut extent = Extent::new(face.clone());
        glyph.paint(LocationRef::default(), &mut extent).ok()?;
        let reach = f64::from(face.units_per_em()) * LARGEST_REACH_EM;
        return extent.painted.map(|painted| painted.intersect(Rect::new(-reach, -reach, reach, reach)));
    }
    let bitmap = largest_bitmap(&font, gid)?;
    bitmap_pixels(&bitmap)?;
    let (width, height) = (f64::from(bitmap.width), f64::from(bitmap.height));
    Some(bitmap_to_units(&bitmap, face).transform_rect_bbox(Rect::new(0.0, 0.0, width, height)))
}

pub fn picture(face: FaceId, gid: u32, pixels_per_em: f64) -> Option<Arc<Picture>> {
    static KNOWN: Shared<(u64, u32, u32), Arc<Picture>> = OnceLock::new();
    let bounds = bounds(face, gid)?;
    let face = fonts::face(face);
    let em = (pixels_per_em.ceil().clamp(SMALLEST_EM.into(), LARGEST_EM.into()) as u32).next_power_of_two();
    let key = (face.serial, gid, em);
    let known = KNOWN.get_or_init(Default::default);
    if let Some(picture) = known.lock().unwrap_or_else(PoisonError::into_inner).get(&key) {
        return picture.clone();
    }
    let drawn = apart_from_text(|| drawn(&face, gid, bounds, em)).map(Arc::new);
    if out_of_time() {
        return None;
    }
    let mut known = known.lock().unwrap_or_else(PoisonError::into_inner);
    let held: usize = known.values().flatten().map(|picture| picture.premultiplied.len() * 4).sum();
    if held > KEPT_BYTES {
        known.clear();
    }
    known.insert(key, drawn.clone());
    drawn
}

fn drawn(face: &Arc<Face>, gid: u32, bounds: Rect, em: u32) -> Option<Picture> {
    let font = Some(face).filter(|face| face.is_installed())?.font()?;
    if let Some(glyph) = font.color_glyphs().get(GlyphId::new(gid)) {
        let most = (LARGEST_WORK / steps(&font, GlyphId::new(gid))? as f64).min(LARGEST_PIXELS);
        let scale = (f64::from(em) / f64::from(face.units_per_em())).min((most / bounds.area()).sqrt());
        let (width, height) = ((bounds.width() * scale).ceil() as u32 + 2, (bounds.height() * scale).ceil() as u32 + 2);
        let to_pixels = Affine::translate((1.0, 1.0)) * Affine::scale_non_uniform(scale, -scale) * Affine::translate((-bounds.x0, -bounds.y1));
        let painted = std::panic::AssertUnwindSafe(|| {
            let mut canvas = Canvas::new(face.clone(), width, height, to_pixels)?;
            glyph.paint(LocationRef::default(), &mut canvas).ok()?;
            canvas.finish()
        });
        let premultiplied = std::panic::catch_unwind(painted).ok()??.data().as_chunks::<4>().0.to_vec();
        return Some(Picture { width, height, premultiplied, to_units: to_pixels.inverse() });
    }
    let bitmap = largest_bitmap(&font, gid)?;
    let mut picture = Picture { width: bitmap.width, height: bitmap.height, premultiplied: bitmap_pixels(&bitmap)?, to_units: bitmap_to_units(&bitmap, face) };
    let mut size = bitmap.ppem_y as u32;
    while size >= em * 2 {
        picture = picture.halved();
        size /= 2;
    }
    Some(picture)
}

fn largest_bitmap<'a>(font: &FontRef<'a>, gid: u32) -> Option<BitmapGlyph<'a>> {
    let glyph = GlyphId::new(gid);
    let glyph = duplicated(font, glyph).unwrap_or(glyph);
    let colored = bitmaps(font).filter_map(|strike| strike.get(glyph)).filter(|bitmap| !matches!(bitmap.data, BitmapData::Mask(_)));
    let usable = colored.filter(|b| b.width > 0 && b.height > 0 && b.width.max(b.height) <= LARGEST_BITMAP_SIDE && b.ppem_x > 0.0 && b.ppem_y > 0.0);
    usable.max_by(|a, b| a.ppem_y.total_cmp(&b.ppem_y))
}

fn duplicated(font: &FontRef<'_>, glyph: GlyphId) -> Option<GlyphId> {
    let sbix = font.sbix().ok()?;
    let copies = sbix.strikes().iter().take(MOST_STRIKES).filter_map(Result::ok).filter_map(|strike| strike.glyph_data(glyph).ok().flatten());
    copies.filter(|data| data.graphic_type() == Tag::new(b"dupe")).find_map(|data| {
        let original = data.data().first_chunk::<2>()?;
        Some(GlyphId::new(u16::from_be_bytes(*original).into()))
    })
}

fn bitmap_to_units(bitmap: &BitmapGlyph<'_>, face: &Face) -> Affine {
    let em = f64::from(face.units_per_em());
    let (x_scale, y_scale) = (em / f64::from(bitmap.ppem_x), em / f64::from(bitmap.ppem_y));
    let drop = if face.info.family.eq_ignore_ascii_case(APPLE_FAMILY) { em * APPLE_DROP_EM } else { 0.0 };
    let height = if bitmap.placement_origin == Origin::BottomLeft { f64::from(bitmap.height) } else { 0.0 };
    let corner = Point::new(
        f64::from(bitmap.bearing_x) + f64::from(bitmap.inner_bearing_x) * x_scale,
        f64::from(bitmap.bearing_y) + (f64::from(bitmap.inner_bearing_y) + height) * y_scale - drop,
    );
    Affine::new([x_scale, 0.0, 0.0, -y_scale, corner.x, corner.y])
}

fn bitmap_pixels(bitmap: &BitmapGlyph<'_>) -> Option<Vec<[u8; 4]>> {
    let count = bitmap.width as usize * bitmap.height as usize;
    let pixels = match bitmap.data {
        BitmapData::Png(data) => {
            let mut limits = image::Limits::default();
            limits.max_image_width = Some(bitmap.width);
            limits.max_image_height = Some(bitmap.height);
            let mut reader = image::ImageReader::with_format(std::io::Cursor::new(data), image::ImageFormat::Png);
            reader.limits(limits);
            let image = reader.decode().ok()?.into_rgba8();
            let scaled = |value: u8, alpha: u8| ((u32::from(value) * u32::from(alpha) + 127) / 255) as u8;
            image.pixels().map(|&image::Rgba([r, g, b, a])| [scaled(r, a), scaled(g, a), scaled(b, a), a]).collect::<Vec<_>>()
        }
        BitmapData::Bgra(data) => data.as_chunks::<4>().0.iter().map(|&[b, g, r, a]| [r, g, b, a]).collect(),
        BitmapData::Mask(_) => return None,
    };
    (pixels.len() == count).then_some(pixels)
}
