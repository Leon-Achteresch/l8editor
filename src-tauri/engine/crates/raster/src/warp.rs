//! Projective warps composited straight into a destination (the layer transform step).

use l8engine_color::{BlendMode, blend_pixel};
use l8engine_geom::{Mat3, Rect, Vec2, vec2};
use rayon::prelude::*;
use std::ops::Range;

use crate::bilinear::{BLOCK, Ray};
use crate::{Image, Px, hash_noise};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Sampling {
    Nearest,
    #[default]
    Bilinear,
    Bicubic,
}

#[derive(Clone, Copy, Debug)]
pub struct WarpOpts {
    pub sampling: Sampling,
    pub opacity: f32,
    pub mode: BlendMode,
    pub seed: u32,
    /// Only touch destination pixels inside this rect (dst pixel coords).
    pub clip: Option<Rect>,
}

impl Default for WarpOpts {
    fn default() -> Self {
        WarpOpts { sampling: Sampling::Bilinear, opacity: 1.0, mode: BlendMode::Normal, seed: 0, clip: None }
    }
}

/// Box-filter halving (for minification).
fn half(src: &Image) -> Image {
    let w = src.width.div_ceil(2).max(1);
    let h = src.height.div_ceil(2).max(1);
    let mut out = Image::new(w, h);
    out.rows_mut().for_each(|(y, row)| {
        for (x, px) in row.iter_mut().enumerate() {
            let (sx, sy) = (2 * x as i64, 2 * y as i64);
            let mut acc = [0.0f32; 4];
            for (dx, dy) in [(0, 0), (1, 0), (0, 1), (1, 1)] {
                let p = src.get_clamped(sx + dx, sy + dy);
                for c in 0..4 {
                    acc[c] += p[c];
                }
            }
            *px = acc.map(|v| v * 0.25);
        }
    });
    out
}

/// Draw `src` transformed by `m` (src pixel space → dst pixel space) onto `dst` with blending.
///
/// Affine transforms with non-stencil modes take a fast path (per-row span clipping, interior
/// bilinear without bounds checks, integer-translation copies, inlined Normal blending); it
/// matches [`composite_warp_reference`] to float rounding.
pub fn composite_warp(dst: &mut Image, src: &Image, m: &Mat3, opts: &WarpOpts) {
    composite_warp_impl(dst, src, m, opts, true, None, None);
}

/// [`composite_warp`], also returning the destination pixels it changed when it knows them:
/// `Some([x0, y0, x1, y1])` (half-open, empty when nothing was drawn) on the fast affine path,
/// `None` otherwise. With `quantize` (an 8/16 bpc destination's levels), the fast path also
/// quantises each pixel it blends ([`crate::quantize_px`]): exactly when this returns `Some`.
pub fn composite_warp_changed(dst: &mut Image, src: &Image, m: &Mat3, opts: &WarpOpts, quantize: Option<f32>) -> Option<[u32; 4]> {
    composite_warp_impl(dst, src, m, opts, true, None, quantize)
}

/// `dst += warp(src) · weight` (plain sum, no blending): motion-blur sub-samples accumulate
/// straight into one buffer instead of one full-size image per sample.
pub fn accumulate_warp(dst: &mut Image, src: &Image, m: &Mat3, sampling: Sampling, weight: f32) {
    let opts = WarpOpts { sampling, ..Default::default() };
    if m.is_affine() && m.inverse().is_some_and(|i| i.is_affine()) {
        composite_warp_impl(dst, src, m, &opts, true, Some(weight), None);
        return;
    }
    let mut tmp = Image::new(dst.width, dst.height);
    composite_warp(&mut tmp, src, m, &opts);
    dst.data.par_iter_mut().zip(tmp.data.par_iter()).for_each(|(d, s)| {
        for c in 0..4 {
            d[c] += s[c] * weight;
        }
    });
}

/// The straightforward per-pixel implementation (reference for the fast path's tests).
pub fn composite_warp_reference(dst: &mut Image, src: &Image, m: &Mat3, opts: &WarpOpts) {
    composite_warp_impl(dst, src, m, opts, false, None, None);
}

const TILE: usize = 16;
const TILE_EDGE_MARGIN: f64 = 1e-6;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Tile {
    Clear,
    Flat,
    Mixed,
}

struct Tiles {
    cols: usize,
    kinds: Vec<Tile>,
}

impl Tiles {
    fn new(img: &Image) -> Tiles {
        let (w, h) = (img.width as usize, img.height as usize);
        let (cols, rows) = (w.div_ceil(TILE), h.div_ceil(TILE));
        let kinds = (0..rows)
            .into_par_iter()
            .flat_map_iter(|ty| {
                let first = &img.data[ty * TILE * w..(ty * TILE + 1) * w];
                let mut kinds: Vec<Tile> = first.iter().step_by(TILE).map(|p| if p[3] == 0.0 { Tile::Clear } else { Tile::Flat }).collect();
                for y in ty * TILE..(ty * TILE + TILE + 1).min(h) {
                    let row = &img.data[y * w..(y + 1) * w];
                    for (tx, kind) in kinds.iter_mut().enumerate() {
                        let mut part = row[tx * TILE..(tx * TILE + TILE + 1).min(w)].iter();
                        let same = match kind {
                            Tile::Clear => part.all(|p| p[3] == 0.0),
                            Tile::Flat => part.all(|p| *p == first[tx * TILE]),
                            Tile::Mixed => continue,
                        };
                        if !same {
                            *kind = Tile::Mixed;
                        }
                    }
                }
                kinds
            })
            .collect();
        Tiles { cols, kinds }
    }

    #[inline(always)]
    fn at(&self, x: usize, y: usize) -> Tile {
        self.kinds.get((y / TILE) * self.cols + x / TILE).copied().unwrap_or(Tile::Mixed)
    }
}

#[inline(always)]
fn steps_in_tile(position: f64, inverse_step: f64) -> usize {
    let low = (position as i32 as usize / TILE * TILE) as f64;
    let edge = if inverse_step > 0.0 { low + TILE as f64 } else { low };
    let steps = (edge - position) * inverse_step - TILE_EDGE_MARGIN;
    steps.clamp(0.0, 1e9) as i32 as usize + 1
}

/// Index range `[lo, hi)` of `i` in `0..n` for which `p0 + i·s` may lie in `[min, max]`
/// (conservative by one step on each side; callers still check per pixel).
fn span(p0: f64, s: f64, min: f64, max: f64, n: usize) -> (usize, usize) {
    if s.abs() < 1e-12 {
        return if p0 >= min - 1e-9 && p0 <= max + 1e-9 { (0, n) } else { (0, 0) };
    }
    let (a, b) = ((min - p0) / s, (max - p0) / s);
    let (a, b) = if a < b { (a, b) } else { (b, a) };
    let lo = (a.floor() - 1.0).max(0.0);
    let hi = (b.ceil() + 2.0).min(n as f64);
    if hi <= lo { (0, 0) } else { (lo as usize, hi as usize) }
}

#[derive(Clone, Copy)]
struct RowSpan {
    a: usize,
    b: usize,
}

impl RowSpan {
    const NONE: RowSpan = RowSpan { a: usize::MAX, b: 0 };
    #[inline(always)]
    fn add(&mut self, run: Range<usize>) {
        self.a = self.a.min(run.start);
        self.b = self.b.max(run.end);
    }
}

fn interior(p0: f64, s: f64, limit: f64, (lo, hi): (usize, usize)) -> (usize, usize) {
    let inside = |i: usize| {
        let v = p0 + s * i as f64 - 0.5;
        v >= 0.0 && v < limit
    };
    let (a, b) = span(p0 - 0.5, s, 0.0, limit, hi);
    let (mut a, mut b) = (a.max(lo), b.min(hi));
    while a < b && !inside(a) {
        a += 1;
    }
    while a < b && !inside(b - 1) {
        b -= 1;
    }
    if a < b { (a, b) } else { (lo, lo) }
}

#[derive(Clone, Copy)]
enum Span<'a> {
    Flat(Px, usize),
    Samples(&'a [Px]),
}

impl Span<'_> {
    #[inline(always)]
    fn visible(&self) -> Range<usize> {
        match self {
            Span::Flat(color, len) => 0..if color[3] > 0.0 { *len } else { 0 },
            Span::Samples(samples) => {
                let first = samples.iter().position(|s| s[3] > 0.0).unwrap_or(samples.len());
                first..samples.iter().rposition(|s| s[3] > 0.0).map_or(first, |last| last + 1)
            }
        }
    }
}

struct AffineSource<'a> {
    img: &'a Image,
    inv: [[f64; 3]; 3],
    sampling: Sampling,
    tiles: Option<&'a Tiles>,
}

fn is_integer_translation(m: &[[f64; 3]; 3]) -> bool {
    m[0][0] == 1.0 && m[1][1] == 1.0 && m[0][1] == 0.0 && m[1][0] == 0.0 && m[0][2].fract() == 0.0 && m[1][2].fract() == 0.0
}

impl AffineSource<'_> {
    fn ray(&self, y: usize, x0: usize, x1: usize) -> (Vec2, Vec2, (usize, usize)) {
        let m = &self.inv;
        let fy = y as f64 + 0.5;
        let p0 = vec2(m[0][0] * (x0 as f64 + 0.5) + m[0][1] * fy + m[0][2], m[1][0] * (x0 as f64 + 0.5) + m[1][1] * fy + m[1][2]);
        let step = vec2(m[0][0], m[1][0]);
        let (ax, bx) = span(p0.x, step.x, -1.0, self.img.width as f64 + 1.0, x1 - x0);
        let (ay, by) = span(p0.y, step.y, -1.0, self.img.height as f64 + 1.0, x1 - x0);
        (p0, step, (ax.max(ay), bx.min(by)))
    }

    fn translated(&self, y: usize, x0: usize, x1: usize) -> Option<(&[Px], usize, usize)> {
        let (_, _, (lo, hi)) = self.ray(y, x0, x1);
        let sy = y as i64 + self.inv[1][2] as i64;
        if lo >= hi || sy < 0 || sy >= self.img.height as i64 {
            return None;
        }
        let (dx, w) = (self.inv[0][2] as i64, self.img.width as usize);
        let xa = (x0 as i64 + lo as i64).max(-dx).max(0) as usize;
        let xb = ((x0 + hi) as i64).min(w as i64 - dx).max(0) as usize;
        if xa >= xb {
            return None;
        }
        let row = &self.img.data[sy as usize * w..(sy as usize + 1) * w];
        Some((&row[(xa as i64 + dx) as usize..(xb as i64 + dx) as usize], xa, xb))
    }

    #[inline(always)]
    fn row(&self, y: usize, x0: usize, x1: usize, mut put: impl FnMut(usize, Span)) -> RowSpan {
        let mut drawn = RowSpan::NONE;
        let mut emit = |x: usize, span: Span| {
            let visible = span.visible();
            if !visible.is_empty() {
                drawn.add(x + visible.start..x + visible.end);
                put(x, span);
            }
        };
        let mut samples = [[0.0; 4]; BLOCK];
        if is_integer_translation(&self.inv) {
            let Some((source, xa, _)) = self.translated(y, x0, x1) else { return drawn };
            for (part, first) in source.chunks(BLOCK).zip((xa..).step_by(BLOCK)) {
                if self.sampling != Sampling::Bicubic {
                    emit(first, Span::Samples(part));
                    continue;
                }
                let samples = &mut samples[..part.len()];
                for (s, p) in samples.iter_mut().zip(part) {
                    *s = p.map(|v| v.max(0.0));
                }
                emit(first, Span::Samples(samples));
            }
            return drawn;
        }
        let (p0, step, (lo, hi)) = self.ray(y, x0, x1);
        if lo >= hi {
            return drawn;
        }
        let (a, b, tiles) = match self.tiles {
            Some(tiles) => {
                let (iw, ih) = (self.img.width as f64, self.img.height as f64);
                let (a, b) = interior(p0.x, step.x, iw - 1.0, interior(p0.y, step.y, ih - 1.0, (lo, hi)));
                (a, b, Some(tiles))
            }
            None => (lo, lo, None),
        };
        let ray = Ray { start: [p0.x, p0.y], step: [step.x, step.y] };
        for edge in [lo..a, b..hi] {
            for first in edge.clone().step_by(BLOCK) {
                let samples = &mut samples[..BLOCK.min(edge.end - first)];
                self.checked(&ray, first, samples);
                emit(x0 + first, Span::Samples(samples));
            }
        }
        let Some(tiles) = tiles else { return drawn };
        let w = self.img.width as usize;
        let moving = [step.x != 0.0, step.y != 0.0];
        let inverse = [1.0 / step.x, 1.0 / step.y];
        let mut i = a;
        while i < b {
            let f = ray.at(i);
            let (x, y) = (f[0] as i32 as usize, f[1] as i32 as usize);
            let mut run = b - i;
            for axis in 0..2 {
                if moving[axis] {
                    run = run.min(steps_in_tile(f[axis], inverse[axis]));
                }
            }
            match tiles.at(x, y) {
                Tile::Clear => {}
                Tile::Flat => emit(x0 + i, Span::Flat(self.img.data[y * w + x], run)),
                Tile::Mixed => {
                    for first in (i..i + run).step_by(BLOCK) {
                        let samples = &mut samples[..BLOCK.min(i + run - first)];
                        ray.sample(&self.img.data, w, first, samples);
                        emit(x0 + first, Span::Samples(samples));
                    }
                }
            }
            i += run;
        }
        drawn
    }

    #[inline(never)]
    fn checked(&self, ray: &Ray, first: usize, samples: &mut [Px]) {
        let (iw, ih) = (self.img.width as f64, self.img.height as f64);
        for (i, s) in samples.iter_mut().enumerate() {
            let i = (first + i) as f64;
            let p = vec2(ray.start[0] + ray.step[0] * i, ray.start[1] + ray.step[1] * i);
            *s = if p.x < -1.0 || p.y < -1.0 || p.x > iw + 1.0 || p.y > ih + 1.0 {
                [0.0; 4]
            } else {
                match self.sampling {
                    Sampling::Nearest => self.img.get(p.x.floor() as i64, p.y.floor() as i64),
                    Sampling::Bilinear => self.img.sample_bilinear(p.x, p.y),
                    Sampling::Bicubic => self.img.sample_bicubic(p.x, p.y),
                }
            };
        }
    }
}

/// Union of changed pixels as `[x0, y0, x1, y1]` (half-open; `x0 >= x1` when empty).
fn union(r: [usize; 4], q: [usize; 4]) -> [usize; 4] {
    match (r[0] < r[2], q[0] < q[2]) {
        (false, _) => q,
        (_, false) => r,
        _ => [r[0].min(q[0]), r[1].min(q[1]), r[2].max(q[2]), r[3].max(q[3])],
    }
}

/// Sampling, blending and destination bounds for an affine row operation.
struct AffineRows {
    sampling: Sampling,
    opacity: f32,
    quantize: Option<f32>,
    bounds: [usize; 4],
    replace_opaque: bool,
}

/// Blend visible source samples and return the rectangle of changed pixels.
fn affine_rows(dst: &mut Image, img: &Image, inv: &Mat3, rows: AffineRows, blend: impl Fn(Px, Px, u32, u32) -> Px + Sync) -> [usize; 4] {
    let AffineRows { sampling, opacity: op, quantize, bounds: [x0, x1, y0, y1], replace_opaque } = rows;
    let levels = quantize.map(|l| (l, 1.0 / l));
    let w = dst.width as usize;
    let int_tx = is_integer_translation(&inv.0);
    let tiles = (sampling == Sampling::Bilinear && !int_tx).then(|| Tiles::new(img));
    let source = AffineSource { img, inv: inv.0, sampling, tiles: tiles.as_ref() };
    let copies = int_tx && replace_opaque && sampling != Sampling::Bicubic && op == 1.0 && levels.is_none();
    dst.data
        .par_chunks_mut(w)
        .enumerate()
        .skip(y0)
        .take(y1 - y0)
        .map(|(y, row)| {
            if copies
                && let Some((pixels, xa, xb)) = source.translated(y, x0, x1)
                && pixels.iter().all(|p| p[3] == 1.0)
            {
                // Normal blending of an opaque row replaces the destination.
                row[xa..xb].copy_from_slice(pixels);
                return [xa, y, xb, y + 1];
            }
            let paint = |x: usize, d: &mut Px, s: Px| {
                *d = blend(*d, if op < 1.0 { s.map(|v| v * op) } else { s }, x as u32, y as u32);
                if let Some((l, inv)) = levels {
                    crate::quantize_px(d, l, inv);
                }
            };
            let changed = source.row(y, x0, x1, |x, span| match span {
                Span::Flat(s, len) => {
                    for (x, d) in (x..).zip(&mut row[x..x + len]) {
                        paint(x, d, s);
                    }
                }
                Span::Samples(samples) => {
                    let pixels = (x..).zip(&mut row[x..x + samples.len()]).zip(samples);
                    if samples.iter().all(|s| s[3] > 0.0) {
                        pixels.for_each(|((x, d), s)| paint(x, d, *s));
                    } else {
                        pixels.filter(|(_, s)| s[3] > 0.0).for_each(|((x, d), s)| paint(x, d, *s));
                    }
                }
            });
            if changed.a < changed.b { [changed.a, y, changed.b, y + 1] } else { NO_ROWS }
        })
        .reduce(|| NO_ROWS, union)
}

const NO_ROWS: [usize; 4] = [usize::MAX, usize::MAX, 0, 0];

fn mip_level(scale: f64, width: u32, height: u32) -> usize {
    let (mut s, mut w, mut h, mut level) = (scale, width, height, 0);
    while s < 0.5 && (level == 0 || (w > 1 && h > 1)) {
        (w, h) = (w.div_ceil(2).max(1), h.div_ceil(2).max(1));
        s *= 2.0;
        level += 1;
    }
    level
}

#[inline(always)]
fn add(d: &mut Px, s: Px) {
    *d = [d[0] + s[0], d[1] + s[1], d[2] + s[2], d[3] + s[3]];
}

struct SubWarp {
    inv: [[f64; 3]; 3],
    level: usize,
    bounds: [usize; 4],
}

pub fn composite_warps(dst: &mut Image, src: &Image, matrices: &[Mat3], opts: &WarpOpts, quantize: Option<f32>) -> Option<[u32; 4]> {
    let weight = 1.0 / matrices.len() as f32;
    if opts.mode.is_stencil() || matrices.iter().any(|m| !m.is_affine() || m.inverse().is_some_and(|i| !i.is_affine())) {
        let mut sum = Image::new(dst.width, dst.height);
        for m in matrices {
            accumulate_warp(&mut sum, src, m, opts.sampling, weight);
        }
        dst.blend_from(&sum, opts.mode, opts.opacity, opts.seed);
        return None;
    }
    let full = Rect::from_size(dst.width as f64, dst.height as f64);
    let mut warps = vec![];
    for m in matrices {
        let Some(inv) = m.inverse() else { continue };
        let mut area = m.map_rect(&Rect::from_size(src.width as f64, src.height as f64)).inflate(1.0).round_out().intersect(&full);
        if let Some(c) = opts.clip {
            area = area.intersect(&c);
        }
        if src.is_empty() || area.is_empty() {
            continue;
        }
        let level = mip_level(m.mean_scale(), src.width, src.height);
        let shrink = 0.5f64.powi(level as i32);
        let bounds = [area.x0.max(0.0) as usize, area.x1.min(full.x1) as usize, area.y0.max(0.0) as usize, area.y1.min(full.y1) as usize];
        warps.push(SubWarp { inv: (Mat3::scale(vec2(shrink, shrink)) * inv).0, level, bounds });
    }
    let Some(top) = warps.iter().map(|w| w.level).max().filter(|_| opts.opacity > 0.0) else { return Some([0; 4]) };
    let mut mips: Vec<Image> = vec![];
    for level in 0..top {
        mips.push(half(if level == 0 { src } else { &mips[level - 1] }));
    }
    let image = |level: usize| if level == 0 { src } else { &mips[level - 1] };
    let tiles: Vec<Option<Tiles>> = (0..=top)
        .map(|level| {
            let read = warps.iter().any(|w| w.level == level && !is_integer_translation(&w.inv));
            (opts.sampling == Sampling::Bilinear && read).then(|| Tiles::new(image(level)))
        })
        .collect();
    let bounds =
        warps.iter().fold([usize::MAX, 0, usize::MAX, 0], |b, w| [b[0].min(w.bounds[0]), b[1].max(w.bounds[1]), b[2].min(w.bounds[2]), b[3].max(w.bounds[3])]);
    let [x0, x1, y0, y1] = bounds;
    let sources: Vec<(AffineSource, [usize; 4])> =
        warps.iter().map(|w| (AffineSource { img: image(w.level), inv: w.inv, sampling: opts.sampling, tiles: tiles[w.level].as_ref() }, w.bounds)).collect();
    let (mode, seed, opacity) = (opts.mode, opts.seed, opts.opacity);
    let levels = quantize.map(|l| (l, 1.0 / l));
    let width = dst.width as usize;
    let changed = dst
        .data
        .par_chunks_mut(width)
        .enumerate()
        .skip(y0)
        .take(y1 - y0)
        .map_init(
            || vec![[0.0f32; 4]; x1 - x0],
            |sum, (y, row)| {
                let mut drawn = RowSpan::NONE;
                for (source, [wx0, wx1, wy0, wy1]) in &sources {
                    if y < *wy0 || y >= *wy1 {
                        continue;
                    }
                    let covered = source.row(y, *wx0, *wx1, |x, span| match span {
                        Span::Flat(s, len) => {
                            let s = s.map(|v| v * weight);
                            for d in &mut sum[x - x0..x - x0 + len] {
                                add(d, s);
                            }
                        }
                        Span::Samples(samples) => {
                            for (d, s) in sum[x - x0..].iter_mut().zip(samples) {
                                if s[3] > 0.0 {
                                    add(d, s.map(|v| v * weight));
                                }
                            }
                        }
                    });
                    drawn = RowSpan { a: drawn.a.min(covered.a), b: drawn.b.max(covered.b) };
                }
                if drawn.a >= drawn.b {
                    return NO_ROWS;
                }
                for (i, (d, s)) in row[drawn.a..drawn.b].iter_mut().zip(&mut sum[drawn.a - x0..drawn.b - x0]).enumerate() {
                    let s = std::mem::take(s);
                    if s[3] <= 0.0 {
                        continue;
                    }
                    let s = s.map(|v| v * opacity);
                    *d = match mode {
                        BlendMode::Normal => blend_pixel(BlendMode::Normal, *d, s, 0.5),
                        BlendMode::Dissolve | BlendMode::DancingDissolve => blend_pixel(mode, *d, s, hash_noise((drawn.a + i) as u32, y as u32, seed)),
                        _ => blend_pixel(mode, *d, s, 0.5),
                    };
                    if let Some((l, inv)) = levels {
                        crate::quantize_px(d, l, inv);
                    }
                }
                [drawn.a, y, drawn.b, y + 1]
            },
        )
        .reduce(|| NO_ROWS, union);
    Some(changed.map(|v| v.min(u32::MAX as usize) as u32))
}

fn composite_warp_impl(
    dst: &mut Image,
    src: &Image,
    m: &Mat3,
    opts: &WarpOpts,
    allow_fast: bool,
    accumulate: Option<f32>,
    quantize: Option<f32>,
) -> Option<[u32; 4]> {
    const NOTHING: Option<[u32; 4]> = Some([0; 4]);
    if src.is_empty() || dst.is_empty() || opts.opacity <= 0.0 {
        return NOTHING;
    }
    let Some(inv) = m.inverse() else { return NOTHING };
    // Minification: pick a pre-filtered level so sampling doesn't alias.
    let scale = m.mean_scale();
    let mut level_img;
    let mut img = src;
    let mut inv = inv;
    if scale < 0.5 && m.is_affine() {
        let mut s = scale;
        let mut f = 1.0;
        level_img = half(src);
        f *= 0.5;
        s *= 2.0;
        while s < 0.5 && level_img.width > 1 && level_img.height > 1 {
            level_img = half(&level_img);
            f *= 0.5;
            s *= 2.0;
        }
        img = &level_img;
        inv = Mat3::scale(vec2(f, f)) * inv;
    }
    let bounds = m.map_rect(&Rect::from_size(src.width as f64, src.height as f64)).inflate(1.0).round_out();
    let full = Rect::from_size(dst.width as f64, dst.height as f64);
    let mut area = bounds.intersect(&full);
    if let Some(c) = opts.clip {
        area = area.intersect(&c);
    }
    if area.is_empty() {
        return NOTHING;
    }
    let (x0, x1) = (area.x0.max(0.0) as usize, area.x1.min(dst.width as f64) as usize);
    let (y0, y1) = (area.y0.max(0.0) as usize, area.y1.min(dst.height as f64) as usize);
    let w = dst.width as usize;
    let affine = inv.is_affine();
    let mode = opts.mode;
    let op = opts.opacity;
    let changed = |r: [usize; 4]| Some(r.map(|v| v.min(u32::MAX as usize) as u32));
    if let Some(k) = accumulate
        && affine
    {
        let r = affine_rows(
            dst,
            img,
            &inv,
            AffineRows { sampling: opts.sampling, opacity: 1.0, quantize: None, bounds: [x0, x1, y0, y1], replace_opaque: false },
            |d, s, _, _| [d[0] + s[0] * k, d[1] + s[1] * k, d[2] + s[2] * k, d[3] + s[3] * k],
        );
        return changed(r);
    }
    if allow_fast && affine && !mode.is_stencil() {
        let r = match mode {
            BlendMode::Normal => affine_rows(
                dst,
                img,
                &inv,
                AffineRows { sampling: opts.sampling, opacity: op, quantize, bounds: [x0, x1, y0, y1], replace_opaque: true },
                |d, s, _, _| {
                    let k = 1.0 - s[3];
                    [s[0] + d[0] * k, s[1] + d[1] * k, s[2] + d[2] * k, s[3] + d[3] * k]
                },
            ),
            BlendMode::Dissolve | BlendMode::DancingDissolve => {
                let seed = opts.seed;
                affine_rows(
                    dst,
                    img,
                    &inv,
                    AffineRows { sampling: opts.sampling, opacity: op, quantize, bounds: [x0, x1, y0, y1], replace_opaque: false },
                    |d, s, x, y| blend_pixel(mode, d, s, hash_noise(x, y, seed)),
                )
            }
            _ => affine_rows(
                dst,
                img,
                &inv,
                AffineRows { sampling: opts.sampling, opacity: op, quantize, bounds: [x0, x1, y0, y1], replace_opaque: false },
                |d, s, _, _| blend_pixel(mode, d, s, 0.5),
            ),
        };
        return changed(r);
    }
    dst.data.par_chunks_mut(w).enumerate().skip(y0).take(y1 - y0).for_each(|(y, row)| {
        let fy = y as f64 + 0.5;
        let mut sp = inv.apply(vec2(x0 as f64 + 0.5, fy));
        let step = inv.apply_vec(vec2(1.0, 0.0));
        for x in x0..x1 {
            let p = if affine {
                let p = sp;
                sp += step;
                p
            } else {
                inv.apply(vec2(x as f64 + 0.5, fy))
            };
            if p.x < -1.0 || p.y < -1.0 || p.x > img.width as f64 + 1.0 || p.y > img.height as f64 + 1.0 {
                if mode.is_stencil() {
                    row[x] = blend_pixel(mode, row[x], [0.0; 4], 0.5);
                }
                continue;
            }
            let mut s = match opts.sampling {
                Sampling::Nearest => img.get(p.x.floor() as i64, p.y.floor() as i64),
                Sampling::Bilinear => img.sample_bilinear(p.x, p.y),
                Sampling::Bicubic => img.sample_bicubic(p.x, p.y),
            };
            if s[3] <= 0.0 && !mode.is_stencil() {
                continue;
            }
            if op < 1.0 {
                for c in s.iter_mut() {
                    *c *= op;
                }
            }
            let n = if matches!(mode, BlendMode::Dissolve | BlendMode::DancingDissolve) { hash_noise(x as u32, y as u32, opts.seed) } else { 0.5 };
            row[x] = blend_pixel(mode, row[x], s, n);
        }
    });
    // Stencil modes also clear everything outside the layer bounds.
    if mode.is_stencil() && matches!(mode, BlendMode::StencilAlpha | BlendMode::StencilLuma) {
        for (y, row) in dst.data.chunks_mut(w).enumerate() {
            for (x, px) in row.iter_mut().enumerate() {
                if x < x0 || x >= x1 || y < y0 || y >= y1 {
                    *px = [0.0; 4];
                }
            }
        }
    }
    None
}

/// Resize with bilinear filtering (box pre-filter when shrinking).
pub fn resample(src: &Image, w: u32, h: u32) -> Image {
    let mut out = Image::new(w, h);
    if src.is_empty() || w == 0 || h == 0 {
        return out;
    }
    let m = Mat3::scale(vec2(w as f64 / src.width as f64, h as f64 / src.height as f64));
    composite_warp(&mut out, src, &m, &WarpOpts::default());
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn identity_warp_copies() {
        let mut src = Image::new(4, 4);
        src.set(1, 2, [0.5, 0.5, 0.5, 1.0]);
        let mut dst = Image::new(4, 4);
        composite_warp(&mut dst, &src, &Mat3::IDENTITY, &WarpOpts::default());
        assert_eq!(dst.get(1, 2), [0.5, 0.5, 0.5, 1.0]);
        assert_eq!(dst.get(0, 0), [0.0; 4]);
    }

    #[test]
    fn translate_by_integer() {
        let mut src = Image::new(4, 4);
        src.set(0, 0, [1.0; 4]);
        let mut dst = Image::new(8, 8);
        composite_warp(&mut dst, &src, &Mat3::translate(vec2(3.0, 2.0)), &WarpOpts::default());
        assert_eq!(dst.get(3, 2), [1.0; 4]);
    }

    fn test_image(w: u32, h: u32, seed: u32) -> Image {
        let mut img = Image::new(w, h);
        for y in 0..h {
            for x in 0..w {
                let a = if (x + y) % 7 == 0 { 0.0 } else { hash_noise(x, y, seed) };
                img.set(x, y, [hash_noise(x, y, seed + 1) * a, hash_noise(x, y, seed + 2) * a, hash_noise(x, y, seed + 3) * a, a]);
            }
        }
        img
    }

    /// The fast affine path equals the reference per-pixel path (modes, filters, transforms).
    #[test]
    fn fast_path_matches_reference() {
        let src = test_image(37, 23, 5);
        let mats = [
            Mat3::IDENTITY,
            Mat3::translate(vec2(5.0, -3.0)),
            Mat3::translate(vec2(-40.0, 2.0)),
            Mat3::translate(vec2(3.25, 7.5)),
            Mat3::translate(vec2(20.0, 10.0)) * Mat3::rotate_deg(23.0) * Mat3::scale(vec2(1.3, 0.8)),
            Mat3::translate(vec2(30.0, 5.0)) * Mat3::rotate_deg(-120.0) * Mat3::scale(vec2(0.7, 0.7)),
            Mat3::translate(vec2(10.0, 10.0)) * Mat3::scale(vec2(-1.0, 1.0)),
            Mat3::scale(vec2(0.3, 0.3)),
        ];
        let modes = [BlendMode::Normal, BlendMode::Add, BlendMode::Multiply, BlendMode::Screen, BlendMode::Dissolve, BlendMode::Overlay];
        for (mi, m) in mats.iter().enumerate() {
            for mode in modes {
                for sampling in [Sampling::Nearest, Sampling::Bilinear, Sampling::Bicubic] {
                    for opacity in [1.0, 0.6] {
                        let opts = WarpOpts { sampling, opacity, mode, seed: 9, clip: None };
                        let mut a = test_image(48, 40, 77);
                        let mut b = a.clone();
                        composite_warp(&mut a, &src, m, &opts);
                        composite_warp_reference(&mut b, &src, m, &opts);
                        for (i, (p, q)) in a.data.iter().zip(&b.data).enumerate() {
                            for c in 0..4 {
                                assert!((p[c] - q[c]).abs() < 1e-4, "mat {mi} {mode:?} {sampling:?} op {opacity} px {i}: {p:?} vs {q:?}");
                            }
                        }
                    }
                }
            }
        }
    }

    /// A mostly transparent source: a thin ring with a few stray pixels (one with negative zero alpha).
    fn sparse_image(w: u32, h: u32) -> Image {
        let mut img = Image::new(w, h);
        let (cx, cy, r) = (w as f32 / 2.0, h as f32 / 2.0, w.min(h) as f32 * 0.4);
        for y in 0..h {
            for x in 0..w {
                let d = ((x as f32 + 0.5 - cx).hypot(y as f32 + 0.5 - cy) - r).abs();
                if d < 1.5 {
                    let a = 1.0 - d / 1.5;
                    img.set(x, y, [0.2 * a, 0.6 * a, a, a]);
                }
            }
        }
        img.set(3, 2, [0.5, 0.5, 0.5, 0.5]);
        img.set(w - 1, h - 1, [1.0; 4]);
        img.set(w / 2, 1, [0.0, 0.0, 0.0, -0.0]);
        img
    }

    #[test]
    fn tiles_describe_every_tap_of_their_samples() {
        let mut img = sparse_image(150, 97);
        for y in 30..70 {
            for x in 50..110 {
                img.set(x, y, [0.3, 0.2, 0.1, 0.6]);
            }
        }
        let tiles = Tiles::new(&img);
        let mut found = [0; 2];
        for y in 0..img.height as usize - 1 {
            for x in 0..img.width as usize - 1 {
                let taps = [(0, 0), (1, 0), (0, 1), (1, 1)].map(|(dx, dy)| img.get(x as i64 + dx, y as i64 + dy));
                match tiles.at(x, y) {
                    Tile::Clear => {
                        found[0] += 1;
                        assert!(taps.iter().all(|p| p[3] == 0.0), "({x}, {y}): {taps:?}");
                    }
                    Tile::Flat => {
                        found[1] += 1;
                        assert!(taps[0][3] > 0.0 && taps.iter().all(|p| *p == taps[0]), "({x}, {y}): {taps:?}");
                    }
                    Tile::Mixed => {}
                }
            }
        }
        assert!(found[0] > 60 * 70 && found[1] >= 2 * TILE * TILE, "{found:?}");
    }

    #[test]
    fn extreme_transforms_draw_without_leaving_the_source() {
        let src = test_image(40, 30, 5);
        let place = Mat3::translate(vec2(30.3, 25.1)) * Mat3::rotate_deg(17.0);
        for (sx, sy) in [(1e-7, 40.0), (40.0, 1e-7), (1e-12, 1.0), (1e6, 1e6), (1e6, 1e-6), (-3.0, 1e-9), (0.0, 1.0)] {
            let m = place * Mat3::scale(vec2(sx, sy)) * Mat3::translate(vec2(-20.0, -15.0));
            let (mut fast, mut reference) = (test_image(64, 50, 1), test_image(64, 50, 1));
            composite_warp(&mut fast, &src, &m, &WarpOpts::default());
            composite_warp_reference(&mut reference, &src, &m, &WarpOpts::default());
            let far = fast.data.iter().zip(&reference.data).filter(|(p, q)| p.iter().zip(*q).any(|(a, b)| (a - b).abs() > 2e-2)).count();
            assert!(far <= 64, "scale {sx} x {sy}: {far} pixels differ");
            composite_warps(&mut fast, &src, &[m, Mat3::translate(vec2(0.4, 0.2)) * m], &WarpOpts::default(), Some(255.0));
        }
    }

    #[test]
    fn steps_stay_inside_the_tile() {
        for i in 0..20_000u32 {
            let position = hash_noise(i, 0, 9) as f64 * 200.0;
            let step = (hash_noise(i, 1, 9) as f64 - 0.5) * 4.0;
            let tile = (position / TILE as f64).floor();
            let steps = steps_in_tile(position, 1.0 / step);
            assert!(steps >= 1);
            let last = position + step * (steps - 1) as f64;
            assert_eq!((last / TILE as f64).floor(), tile, "{position} + {step} * {steps}");
        }
    }

    #[test]
    fn transparent_runs_preserve_rotated_reflected_and_clipped_pixels() {
        let src = sparse_image(150, 97);
        for angle in (0..360).step_by(15) {
            for scale in [vec2(1.1, 0.7), vec2(-0.8, 1.3)] {
                let m = Mat3::translate(vec2(80.25, 65.5)) * Mat3::rotate_deg(angle as f64) * Mat3::scale(scale) * Mat3::translate(vec2(-75.0, -48.5));
                let opts = WarpOpts { mode: BlendMode::Add, opacity: 0.6, clip: Some(Rect::new(3.5, 7.0, 150.0, 120.25)), ..Default::default() };
                let mut fast = test_image(173, 141, 7);
                let mut reference = fast.clone();
                composite_warp(&mut fast, &src, &m, &opts);
                composite_warp_reference(&mut reference, &src, &m, &opts);
                for (i, (p, q)) in fast.data.iter().zip(&reference.data).enumerate() {
                    for c in 0..4 {
                        assert!((p[c] - q[c]).abs() < 1e-4, "angle {angle}, scale {scale:?}, pixel {i}: {p:?} vs {q:?}");
                    }
                }
            }
        }
    }

    #[test]
    fn opaque_translation_preserves_other_blends_and_quantization() {
        let src = Image::filled(67, 43, [0.137, 0.391, 0.711, 1.0]);
        for mode in [BlendMode::Normal, BlendMode::Add, BlendMode::Multiply, BlendMode::Screen] {
            for opacity in [1.0, 0.6] {
                for quantize in [None, Some(255.0), Some(32768.0)] {
                    let m = Mat3::translate(vec2(3.0, -5.0));
                    let opts = WarpOpts { mode, opacity, ..Default::default() };
                    let mut fast = test_image(73, 51, 9);
                    let mut reference = fast.clone();
                    composite_warp_changed(&mut fast, &src, &m, &opts, quantize);
                    composite_warp_reference(&mut reference, &src, &m, &opts);
                    if let Some(levels) = quantize {
                        for y in 0..38 {
                            for x in 3..70 {
                                crate::quantize_px(&mut reference.data[y * 73 + x], levels, 1.0 / levels);
                            }
                        }
                    }
                    assert_eq!(fast.data, reference.data, "{mode:?}, opacity {opacity}, levels {quantize:?}");
                }
            }
        }
    }

    /// The changed rectangle holds every pixel a warp changed, and the skipped transparent
    /// samples leave the result as the reference path draws it.
    #[test]
    fn changed_rect_covers_the_changed_pixels() {
        let src = sparse_image(90, 70);
        let mats = [
            Mat3::translate(vec2(7.0, 3.0)),
            Mat3::translate(vec2(10.25, 4.5)),
            Mat3::translate(vec2(60.0, 50.0)) * Mat3::rotate_deg(33.0) * Mat3::scale(vec2(0.9, 1.2)) * Mat3::translate(vec2(-45.0, -35.0)),
            Mat3::translate(vec2(-30.0, -20.0)),
            Mat3::scale(vec2(0.3, 0.3)),
        ];
        for (mi, m) in mats.iter().enumerate() {
            for mode in [BlendMode::Normal, BlendMode::Add, BlendMode::Dissolve] {
                let opts = WarpOpts { mode, seed: 3, ..Default::default() };
                let before = test_image(120, 100, 4);
                let mut a = before.clone();
                let r = composite_warp_changed(&mut a, &src, m, &opts, None);
                let Some([x0, y0, x1, y1]) = r else { panic!("mat {mi}: the fast path tracks what it changed") };
                for (i, (p, q)) in a.data.iter().zip(&before.data).enumerate() {
                    let (x, y) = (i as u32 % a.width, i as u32 / a.width);
                    if p != q {
                        assert!(x >= x0 && x < x1 && y >= y0 && y < y1, "mat {mi} {mode:?}: ({x}, {y}) changed outside {r:?}");
                    }
                }
                let mut b = before.clone();
                composite_warp_reference(&mut b, &src, m, &opts);
                for (i, (p, q)) in a.data.iter().zip(&b.data).enumerate() {
                    for c in 0..4 {
                        assert!((p[c] - q[c]).abs() < 1e-4, "mat {mi} {mode:?} px {i}: {p:?} vs {q:?}");
                    }
                }
            }
        }
        let mut dst = Image::new(10, 10);
        assert_eq!(composite_warp_changed(&mut dst, &Image::new(4, 4), &Mat3::IDENTITY, &WarpOpts::default(), None), Some([u32::MAX, u32::MAX, 0, 0]));
        let stencil = WarpOpts { mode: BlendMode::StencilAlpha, ..Default::default() };
        assert_eq!(composite_warp_changed(&mut dst, &src, &Mat3::IDENTITY, &stencil, Some(255.0)), None, "stencils change the whole destination");
    }

    /// Quantising while blending equals blending, then quantising the changed rectangle of an
    /// already quantised destination (what an 8/16 bpc comp did after every layer), bit for bit.
    #[test]
    fn quantize_while_blending_matches_quantizing_after() {
        let src = sparse_image(90, 70);
        let mats = [Mat3::translate(vec2(7.0, 3.0)), Mat3::translate(vec2(60.0, 50.0)) * Mat3::rotate_deg(33.0) * Mat3::translate(vec2(-45.0, -35.0))];
        for m in &mats {
            for mode in [BlendMode::Normal, BlendMode::Screen, BlendMode::Dissolve] {
                for (levels, opacity) in [(255.0f32, 1.0), (32_768.0, 0.7)] {
                    let mut before = test_image(120, 100, 8);
                    for p in &mut before.data {
                        crate::quantize_px(p, levels, 1.0 / levels);
                    }
                    let opts = WarpOpts { mode, opacity, seed: 5, ..Default::default() };
                    let mut after = before.clone();
                    let Some([x0, y0, x1, y1]) = composite_warp_changed(&mut after, &src, m, &opts, None) else { panic!("fast path") };
                    for y in y0..y1 {
                        for x in x0..x1 {
                            let i = after.idx(x, y);
                            crate::quantize_px(&mut after.data[i], levels, 1.0 / levels);
                        }
                    }
                    let mut fused = before.clone();
                    let r = composite_warp_changed(&mut fused, &src, m, &opts, Some(levels));
                    assert_eq!(r, Some([x0, y0, x1, y1]));
                    for (i, (p, q)) in fused.data.iter().zip(&after.data).enumerate() {
                        assert_eq!(p.map(f32::to_bits), q.map(f32::to_bits), "{mode:?} {levels} px {i}");
                    }
                }
            }
        }
    }

    #[test]
    fn composite_warps_matches_accumulating_and_blending() {
        let src = sparse_image(90, 70);
        let moving = |scale: f64| -> Vec<Mat3> {
            (0..9)
                .map(|i| {
                    Mat3::translate(vec2(40.0 + i as f64 * 2.3, 45.0 - i as f64))
                        * Mat3::rotate_deg(12.0 + i as f64)
                        * Mat3::scale(vec2(scale, scale * 0.9))
                        * Mat3::translate(vec2(-45.0, -35.0))
                })
                .collect()
        };
        let persp = Mat3::square_to_quad([vec2(5.0, 4.0), vec2(40.0, 2.0), vec2(44.0, 30.0), vec2(2.0, 35.0)]) * Mat3::scale(vec2(1.0 / 90.0, 1.0 / 70.0));
        let sets = [
            moving(1.1),
            moving(0.2),
            vec![Mat3::translate(vec2(3.0, 4.0)), Mat3::translate(vec2(5.0, 4.0)), Mat3::translate(vec2(5.5, 4.0))],
            vec![Mat3::translate(vec2(500.0, 4.0)), Mat3::translate(vec2(-300.0, 0.0))],
            vec![Mat3::scale(vec2(0.0, 1.0)), Mat3::IDENTITY],
            vec![persp, Mat3::IDENTITY],
        ];
        for (si, matrices) in sets.iter().enumerate() {
            for mode in [BlendMode::Normal, BlendMode::Screen, BlendMode::Dissolve, BlendMode::StencilAlpha] {
                for sampling in [Sampling::Nearest, Sampling::Bilinear, Sampling::Bicubic] {
                    for (levels, opacity) in [(None, 1.0), (Some(255.0f32), 0.7)] {
                        let mut before = test_image(120, 100, 8);
                        if let Some(l) = levels {
                            before.data.iter_mut().for_each(|p| crate::quantize_px(p, l, 1.0 / l));
                        }
                        let opts = WarpOpts { sampling, mode, opacity, seed: 5, clip: None };
                        let mut expected = before.clone();
                        let mut sum = Image::new(120, 100);
                        for m in matrices {
                            accumulate_warp(&mut sum, &src, m, sampling, 1.0 / matrices.len() as f32);
                        }
                        expected.blend_from(&sum, mode, opacity, 5);
                        let mut got = before.clone();
                        let changed = composite_warps(&mut got, &src, matrices, &opts, levels);
                        assert_eq!(changed.is_none(), mode.is_stencil() || si == 5);
                        if let (Some(l), Some(_)) = (levels, changed) {
                            expected.data.iter_mut().for_each(|p| crate::quantize_px(p, l, 1.0 / l));
                        }
                        for (i, (p, q)) in got.data.iter().zip(&expected.data).enumerate() {
                            assert_eq!(p.map(f32::to_bits), q.map(f32::to_bits), "set {si} {mode:?} {sampling:?} {levels:?} px {i}: {p:?} vs {q:?}");
                            let (x, y) = (i as u32 % 120, i as u32 / 120);
                            if let Some([x0, y0, x1, y1]) = changed
                                && *p != before.data[i]
                            {
                                assert!(x >= x0 && x < x1 && y >= y0 && y < y1, "({x}, {y}) changed outside {changed:?}");
                            }
                        }
                    }
                }
            }
        }
    }

    /// Accumulating sub-samples equals warping each into its own image and summing.
    #[test]
    fn accumulate_matches_per_sample_images() {
        let src = test_image(30, 20, 11);
        let persp = Mat3::square_to_quad([vec2(5.0, 4.0), vec2(40.0, 2.0), vec2(44.0, 30.0), vec2(2.0, 35.0)]) * Mat3::scale(vec2(1.0 / 30.0, 1.0 / 20.0));
        let mats = [Mat3::translate(vec2(3.0, 4.0)), Mat3::translate(vec2(5.5, 4.25)) * Mat3::rotate_deg(12.0), persp];
        let k = 1.0 / mats.len() as f32;
        let mut fast = Image::new(48, 40);
        let mut slow = Image::new(48, 40);
        for m in &mats {
            accumulate_warp(&mut fast, &src, m, Sampling::Bilinear, k);
            let mut img = Image::new(48, 40);
            composite_warp_reference(&mut img, &src, m, &WarpOpts::default());
            for (a, b) in slow.data.iter_mut().zip(&img.data) {
                for c in 0..4 {
                    a[c] += b[c] * k;
                }
            }
        }
        for (p, q) in fast.data.iter().zip(&slow.data) {
            for c in 0..4 {
                assert!((p[c] - q[c]).abs() < 1e-4, "{p:?} vs {q:?}");
            }
        }
    }

    #[test]
    fn downscale_preserves_average() {
        let src = Image::filled(64, 64, [0.25, 0.5, 0.75, 1.0]);
        let out = resample(&src, 8, 8);
        let p = out.get(4, 4);
        assert!((p[1] - 0.5).abs() < 1e-4 && (p[3] - 1.0).abs() < 1e-4, "{p:?}");
    }
}
