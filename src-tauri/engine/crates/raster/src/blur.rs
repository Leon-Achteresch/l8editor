//! Blurs: separable box passes (exact running sums) approximating Gaussians, a sampled Gaussian
//! kernel for small sigmas, plus directional and radial (spin/zoom) blurs.
//!
//! All horizontal passes run on one row at a time and all vertical passes on one narrow strip of
//! columns, between small scratch buffers, so a blur reads and writes the image twice regardless
//! of the number of passes.

use rayon::prelude::*;

use crate::box_columns::box_columns;
use crate::{Image, Px};

const STRIP: usize = 64;

enum Kernel {
    Boxes(Vec<usize>),
    Taps(Vec<f64>),
}

impl Kernel {
    fn is_empty(&self) -> bool {
        match self {
            Kernel::Boxes(radii) => radii.is_empty(),
            Kernel::Taps(taps) => taps.is_empty(),
        }
    }
}

fn box_row(src: &[Px], out: &mut [Px], r: usize, repeat: bool) {
    let w = src.len();
    let norm = 1.0 / (2 * r + 1) as f32;
    let get = |i: isize| -> Px {
        if i < 0 {
            if repeat { src[0] } else { [0.0; 4] }
        } else if i as usize >= w {
            if repeat { src[w - 1] } else { [0.0; 4] }
        } else {
            src[i as usize]
        }
    };
    let mut acc = [0.0f32; 4];
    for i in -(r as isize)..=(r as isize) {
        let p = get(i);
        for c in 0..4 {
            acc[c] += p[c];
        }
    }
    let mut step = |o: &mut Px, add: Px, sub: Px| {
        *o = acc.map(|v| v * norm);
        for c in 0..4 {
            acc[c] += add[c] - sub[c];
        }
    };
    let (left, right) = if w > 2 * r + 1 { (r, w - r - 1) } else { (w, w) };
    for (x, o) in out[..left].iter_mut().enumerate() {
        step(o, get((x + r + 1) as isize), get(x as isize - r as isize));
    }
    if left < right {
        for ((o, add), sub) in out[left..right].iter_mut().zip(&src[2 * r + 1..]).zip(src) {
            step(o, *add, *sub);
        }
    }
    for (x, o) in out[right..].iter_mut().enumerate() {
        step(o, get((right + x + r + 1) as isize), get((right + x) as isize - r as isize));
    }
}

fn line(src: &[Px], w: usize, i: isize, repeat: bool) -> Option<&[Px]> {
    let h = (src.len() / w) as isize;
    let i = if repeat { i.clamp(0, h - 1) } else { i };
    (i >= 0 && i < h).then(|| &src[i as usize * w..(i as usize + 1) * w])
}

fn add_weighted(acc: &mut [[f64; 4]], src: &[Px], weight: f64) {
    for (a, p) in acc.iter_mut().zip(src) {
        for c in 0..4 {
            a[c] += f64::from(p[c]) * weight;
        }
    }
}

fn taps_row(src: &[Px], out: &mut [Px], taps: &[f64], acc: &mut Vec<[f64; 4]>, repeat: bool) {
    let w = src.len();
    acc.clear();
    acc.resize(w, [0.0; 4]);
    let r = taps.len() / 2;
    for (i, &weight) in taps.iter().enumerate() {
        let (before, after) = (r.saturating_sub(i).min(w), i.saturating_sub(r).min(w));
        if repeat {
            add_weighted(&mut acc[..before], &vec![src[0]; before], weight);
            add_weighted(&mut acc[w - after..], &vec![src[w - 1]; after], weight);
        }
        add_weighted(&mut acc[before..w - after], &src[after..w - before], weight);
    }
    for (o, a) in out.iter_mut().zip(acc) {
        *o = a.map(|v| v as f32);
    }
}

fn taps_lines(src: &[Px], out: &mut [Px], w: usize, taps: &[f64], repeat: bool) {
    let r = (taps.len() / 2) as isize;
    let mut acc = [[0.0f64; 4]; STRIP];
    let acc = &mut acc[..w];
    for (y, o) in out.chunks_exact_mut(w).enumerate() {
        acc.fill([0.0; 4]);
        for (i, &weight) in taps.iter().enumerate() {
            if let Some(p) = line(src, w, y as isize + i as isize - r, repeat) {
                add_weighted(acc, p, weight);
            }
        }
        for (o, a) in o.iter_mut().zip(&*acc) {
            *o = a.map(|v| v as f32);
        }
    }
}

fn filter_rows(img: &mut Image, source: Option<&Image>, kernel: &Kernel, repeat: bool) {
    let w = img.width as usize;
    let scratch = || (vec![[0.0f32; 4]; w], vec![[0.0f32; 4]; w], Vec::new());
    img.data.par_chunks_mut(w).enumerate().for_each_init(scratch, |(a, b, acc), (y, row)| {
        a.copy_from_slice(source.map_or(&*row, |s| &s.data[y * w..(y + 1) * w]));
        match kernel {
            Kernel::Taps(taps) if !taps.is_empty() => {
                taps_row(a, b, taps, acc, repeat);
                std::mem::swap(a, b);
            }
            Kernel::Taps(_) => {}
            Kernel::Boxes(radii) => {
                for radius in radii {
                    box_row(a, b, *radius, repeat);
                    std::mem::swap(a, b);
                }
            }
        }
        row.copy_from_slice(a);
    });
}

fn filter_columns(img: &mut Image, kernel: &Kernel, repeat: bool) {
    let (w, h) = (img.width as usize, img.height as usize);
    if kernel.is_empty() {
        return;
    }
    let mut strips: Vec<Vec<&mut [Px]>> = (0..w.div_ceil(STRIP)).map(|_| Vec::with_capacity(h)).collect();
    for row in img.data.chunks_mut(w) {
        for (strip, part) in strips.iter_mut().zip(row.chunks_mut(STRIP)) {
            strip.push(part);
        }
    }
    let scratch = || (vec![[0.0f32; 4]; STRIP * h], vec![[0.0f32; 4]; STRIP * h]);
    match kernel {
        Kernel::Boxes(radii) => strips.into_par_iter().for_each(|mut strip| box_columns(&mut strip, radii, repeat)),
        Kernel::Taps(taps) => strips.into_par_iter().for_each_init(scratch, |(a, b), mut strip| {
            let sw = strip[0].len();
            for (line, part) in a.chunks_exact_mut(sw).zip(&strip) {
                line.copy_from_slice(part);
            }
            taps_lines(&a[..sw * h], &mut b[..sw * h], sw, taps, repeat);
            for (line, part) in b.chunks_exact(sw).zip(&mut strip) {
                part.copy_from_slice(line);
            }
        }),
    }
}

fn separable(img: &Image, rows: &Kernel, columns: &Kernel, repeat: bool) -> Image {
    if img.is_empty() || (rows.is_empty() && columns.is_empty()) {
        return img.clone();
    }
    let mut out = Image::for_overwrite(img.width, img.height);
    filter_rows(&mut out, Some(img), rows, repeat);
    filter_columns(&mut out, columns, repeat);
    out
}

fn separable_in_place(img: &mut Image, rows: &Kernel, columns: &Kernel, repeat: bool) {
    if img.is_empty() {
        return;
    }
    if !rows.is_empty() {
        filter_rows(img, None, rows, repeat);
    }
    filter_columns(img, columns, repeat);
}

fn boxes(radii: Vec<usize>) -> Kernel {
    Kernel::Boxes(radii.into_iter().filter(|r| *r > 0).map(affordable_radius).collect())
}

/// Filling a box takes as long as it is wide.
const WIDEST_BOX: usize = 50_000;

/// `r`, or no blur at all once a preview with a deadline cannot afford a box that wide.
pub fn affordable_radius(r: usize) -> usize {
    if crate::patience::exceeds(r as f64, WIDEST_BOX as f64) { 0 } else { r }
}

/// Box radii for `n` passes approximating a Gaussian of `sigma` (Kovesi / "boxes for Gauss").
pub fn box_radii(sigma: f64, n: usize) -> Vec<usize> {
    if sigma <= 0.0 || crate::patience::exceeds(sigma, WIDEST_BOX as f64) {
        return vec![0; n];
    }
    let w_ideal = (12.0 * sigma * sigma / n as f64 + 1.0).sqrt();
    let mut wl = w_ideal.floor() as i64;
    if wl % 2 == 0 {
        wl -= 1;
    }
    let wu = wl + 2;
    let m_ideal = (12.0 * sigma * sigma - (n as i64 * wl * wl) as f64 - 4.0 * n as f64 * wl as f64 - 3.0 * n as f64) / (-4.0 * wl as f64 - 4.0);
    let m = m_ideal.round() as i64;
    (0..n as i64).map(|i| (((if i < m { wl } else { wu }) - 1) / 2).max(0) as usize).collect()
}

/// Separable box blur with given radii, `iterations` passes.
pub fn box_blur(img: &Image, rx: usize, ry: usize, iterations: usize, repeat: bool) -> Image {
    let n = iterations.max(1);
    separable(img, &boxes(vec![rx; n]), &boxes(vec![ry; n]), repeat)
}

/// Gaussian blur with standard deviations in pixels (3 box passes per axis).
pub fn gaussian_blur(img: &Image, sigma_x: f64, sigma_y: f64, repeat: bool) -> Image {
    separable(img, &gaussian_boxes(sigma_x), &gaussian_boxes(sigma_y), repeat)
}

fn gaussian_boxes(sigma: f64) -> Kernel {
    boxes(if sigma > 0.05 { box_radii(sigma, 3) } else { vec![] })
}

pub fn gaussian_blur_in_place(img: &mut Image, sigma_x: f64, sigma_y: f64, repeat: bool) {
    separable_in_place(img, &gaussian_boxes(sigma_x), &gaussian_boxes(sigma_y), repeat);
}

/// Below this sigma (pixels) three integer-radius box passes are too coarse (sigma under ~0.6 is
/// a no-op and the result steps between a few shapes), so [`gaussian_blur_exact`] is used instead.
const EXACT_SIGMA_BELOW: f64 = 3.0;

/// True when a Gaussian of these per-axis sigmas should use [`gaussian_blur_exact`].
pub fn gaussian_is_exact(sigma_x: f64, sigma_y: f64) -> bool {
    sigma_x.max(sigma_y) < EXACT_SIGMA_BELOW
}

/// The sampled Gaussian (radius 3 sigma) one separable pass weights its pixels with.
fn gaussian_taps(sigma: f64) -> Kernel {
    // Below 1e-3 the kernel is the identity in f64; tiny sigmas would also make 2σ² underflow to 0 (NaN taps).
    if sigma.is_nan() || sigma <= 1e-3 {
        return Kernel::Taps(vec![]);
    }
    let r = (sigma * 3.0).ceil() as i64;
    let mut k: Vec<f64> = (-r..=r).map(|i| (-((i * i) as f64) / (2.0 * sigma * sigma)).exp()).collect();
    let total: f64 = k.iter().sum();
    k.iter_mut().for_each(|v| *v /= total);
    Kernel::Taps(k)
}

/// Gaussian blur as a true sampled kernel, continuous in sigma (for small sigmas, see
/// [`gaussian_is_exact`]).
pub fn gaussian_blur_exact(img: &Image, sigma_x: f64, sigma_y: f64, repeat: bool) -> Image {
    separable(img, &gaussian_taps(sigma_x), &gaussian_taps(sigma_y), repeat)
}

pub fn gaussian_blur_exact_in_place(img: &mut Image, sigma_x: f64, sigma_y: f64, repeat: bool) {
    separable_in_place(img, &gaussian_taps(sigma_x), &gaussian_taps(sigma_y), repeat);
}

/// Motion blur along `angle_deg` (0 = vertical in AE's Directional Blur, measured clockwise from
/// up) over `length` pixels.
pub fn directional_blur(img: &Image, angle_deg: f64, length: f64) -> Image {
    if length < 0.5 {
        return img.clone();
    }
    let a = angle_deg.to_radians();
    let (dx, dy) = (a.sin(), -a.cos());
    let n = (length.ceil() as usize * 2 + 1).clamp(3, 257);
    let mut out = Image::new(img.width, img.height);
    out.rows_mut().for_each(|(y, row)| {
        for (x, px) in row.iter_mut().enumerate() {
            let mut acc = [0.0f32; 4];
            for i in 0..n {
                let t = (i as f64 / (n - 1) as f64 - 0.5) * length;
                let p = img.sample_bilinear(x as f64 + 0.5 + dx * t, y as f64 + 0.5 + dy * t);
                for c in 0..4 {
                    acc[c] += p[c];
                }
            }
            *px = acc.map(|v| v / n as f32);
        }
    });
    out
}

/// Radial blur around `center`: `spin` (degrees) or zoom (`amount` as a fraction of distance).
pub fn radial_blur(img: &Image, center: (f64, f64), amount: f64, zoom: bool) -> Image {
    if amount.abs() < 1e-6 {
        return img.clone();
    }
    let n = 32usize;
    let mut out = Image::new(img.width, img.height);
    out.rows_mut().for_each(|(y, row)| {
        for (x, px) in row.iter_mut().enumerate() {
            let (vx, vy) = (x as f64 + 0.5 - center.0, y as f64 + 0.5 - center.1);
            let mut acc = [0.0f32; 4];
            for i in 0..n {
                let t = i as f64 / (n - 1) as f64 - 0.5;
                let (sx, sy) = if zoom {
                    let k = 1.0 + t * amount;
                    (center.0 + vx * k, center.1 + vy * k)
                } else {
                    let (s, c) = (t * amount).to_radians().sin_cos();
                    (center.0 + vx * c - vy * s, center.1 + vx * s + vy * c)
                };
                // Samples outside the image repeat its edge: After Effects' Radial Blur keeps a
                // layer's edges (cases 713, 829) instead of fading them toward transparency.
                let p = img.sample_bilinear(sx.clamp(0.5, (img.width as f64 - 0.5).max(0.5)), sy.clamp(0.5, (img.height as f64 - 0.5).max(0.5)));
                for ch in 0..4 {
                    acc[ch] += p[ch];
                }
            }
            *px = acc.map(|v| v / n as f32);
        }
    });
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gaussian_preserves_mass() {
        let mut img = Image::new(64, 64);
        img.set(32, 32, [1.0; 4]);
        let b = gaussian_blur(&img, 4.0, 4.0, false);
        let sum: f32 = b.data.iter().map(|p| p[3]).sum();
        assert!((sum - 1.0).abs() < 1e-3, "{sum}");
        assert!(b.get(32, 32)[3] < 0.05);
    }

    #[test]
    fn an_endless_blur_gives_a_limited_preview_up() {
        use crate::patience::{limited, out_of_time};
        let soon = web_time::Instant::now() + std::time::Duration::from_secs(60);
        let img = Image::new(4, 4);
        limited(Some(soon), || assert!(gaussian_blur(&img, 30.0, 30.0, true).width == 4 && !out_of_time()));
        limited(Some(soon), || assert!(gaussian_blur(&img, 1e18, 1e18, true).width == 4 && out_of_time()));
        limited(Some(soon), || assert!(box_blur(&img, usize::MAX, 0, 3, true).width == 4 && out_of_time()));
    }

    #[test]
    fn vanishing_or_nan_sigma_leaves_the_image_unchanged() {
        let mut img = Image::new(5, 5);
        img.set(2, 2, [1.0, 0.5, 0.25, 1.0]);
        for s in [1e-200, f64::MIN_POSITIVE, f64::NAN] {
            let b = gaussian_blur_exact(&img, s, s, false);
            assert!(b.data.iter().all(|p| p.iter().all(|v| v.is_finite())), "sigma {s}");
            assert_eq!(b, img, "sigma {s}");
        }
    }

    #[test]
    fn flat_image_stays_flat_with_repeat() {
        let img = Image::filled(20, 10, [0.5, 0.5, 0.5, 1.0]);
        let b = gaussian_blur(&img, 3.0, 3.0, true);
        assert!(b.data.iter().all(|p| (p[0] - 0.5).abs() < 1e-5));
    }

    /// Direct (windowed sum) box filter along x or y: the definition the passes must match.
    fn box_ref(img: &Image, r: usize, vertical: bool, repeat: bool) -> Image {
        let mut out = Image::new(img.width, img.height);
        let (w, h) = (img.width as i64, img.height as i64);
        for y in 0..h {
            for x in 0..w {
                let mut acc = [0.0f64; 4];
                for k in -(r as i64)..=(r as i64) {
                    let (sx, sy) = if vertical { (x, y + k) } else { (x + k, y) };
                    let p = if repeat { img.get_clamped(sx, sy) } else { img.get(sx, sy) };
                    for c in 0..4 {
                        acc[c] += p[c] as f64;
                    }
                }
                out.set(x as u32, y as u32, acc.map(|v| (v / (2 * r + 1) as f64) as f32));
            }
        }
        out
    }

    #[test]
    fn passes_match_direct_box_filter() {
        let mut img = Image::new(70, 301);
        for y in 0..301 {
            for x in 0..70 {
                let v = crate::hash_noise(x, y, 3);
                img.set(x, y, [v * 0.5, v * 0.25, v, v]);
            }
        }
        for repeat in [false, true] {
            for (rx, ry) in [(0, 3), (2, 0), (5, 9), (40, 70), (1, 200), (80, 400)] {
                let fast = separable(&img, &boxes(vec![rx, rx + 1]), &boxes(vec![ry, ry / 2]), repeat);
                let mut slow = img.clone();
                for r in [rx, rx + 1] {
                    slow = box_ref(&slow, r, false, repeat);
                }
                for r in [ry, ry / 2] {
                    slow = box_ref(&slow, r, true, repeat);
                }
                for (i, (p, q)) in fast.data.iter().zip(&slow.data).enumerate() {
                    for c in 0..4 {
                        assert!((p[c] - q[c]).abs() < 1e-4, "r {rx},{ry} repeat {repeat} px {i}: {p:?} vs {q:?}");
                    }
                }
            }
        }
    }

    #[test]
    fn sampled_kernel_matches_direct_sums_on_small_and_large_images() {
        for (w, h) in [(1, 1), (3, 2), (33, 5), (70, 41)] {
            let mut img = Image::new(w, h);
            for y in 0..h {
                for x in 0..w {
                    let v = crate::hash_noise(x, y, 7);
                    img.set(x, y, [v * 0.5, v * 0.25, v, v]);
                }
            }
            for repeat in [false, true] {
                for (sx, sy) in [(0.4, 2.9), (1.7, 0.0), (0.0, 1.2)] {
                    let mut slow = img.clone();
                    for (kernel, vertical) in [(gaussian_taps(sx), false), (gaussian_taps(sy), true)] {
                        let Kernel::Taps(taps) = kernel else { panic!("a sampled kernel") };
                        if taps.is_empty() {
                            continue;
                        }
                        let src = slow.clone();
                        for y in 0..h {
                            for x in 0..w {
                                let mut acc = [0.0f64; 4];
                                for (i, weight) in taps.iter().enumerate() {
                                    let d = i as i64 - (taps.len() / 2) as i64;
                                    let (qx, qy) = if vertical { (x as i64, y as i64 + d) } else { (x as i64 + d, y as i64) };
                                    let p = if repeat { src.get_clamped(qx, qy) } else { src.get(qx, qy) };
                                    for c in 0..4 {
                                        acc[c] += p[c] as f64 * weight;
                                    }
                                }
                                slow.set(x, y, acc.map(|v| v as f32));
                            }
                        }
                    }
                    assert_eq!(gaussian_blur_exact(&img, sx, sy, repeat), slow, "{w}x{h} sigma {sx},{sy} repeat {repeat}");
                }
            }
        }
    }

    #[test]
    fn blurring_in_place_equals_blurring_a_copy() {
        for (w, h) in [(1, 9), (9, 1), (47, 65), (0, 4)] {
            let mut img = Image::new(w, h);
            for (i, p) in img.data.iter_mut().enumerate() {
                *p = [crate::hash_noise(i as u32, 1, 2); 4];
            }
            for (sx, sy) in [(4.0, 6.0), (0.0, 5.0), (5.0, 0.0), (0.0, 0.0)] {
                for repeat in [false, true] {
                    let mut boxed = img.clone();
                    gaussian_blur_in_place(&mut boxed, sx, sy, repeat);
                    assert_eq!(boxed, gaussian_blur(&img, sx, sy, repeat));
                    let mut exact = img.clone();
                    gaussian_blur_exact_in_place(&mut exact, sx / 3.0, sy / 3.0, repeat);
                    assert_eq!(exact, gaussian_blur_exact(&img, sx / 3.0, sy / 3.0, repeat));
                }
            }
        }
    }

    #[test]
    fn radii_sane() {
        let r = box_radii(10.0, 3);
        assert_eq!(r.len(), 3);
        assert!(r.iter().all(|&v| (7..=10).contains(&v)), "{r:?}");
    }
}
