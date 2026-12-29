use super::raster::Target;
use super::scene::{Material, Scene};
use super::shade::dot;

const BEND: f32 = 0.05;
const FROST: f32 = 0.045;
const FILM: f32 = 0.55;
const FROST_TAPS: usize = 12;
const GOLDEN_ANGLE: f32 = 2.399_963_1;

pub(crate) struct Backdrop {
    pub width: usize,
    pub height: usize,
    pub color: Vec<[f32; 4]>,
}

impl Backdrop {
    pub fn of(t: &Target) -> Backdrop {
        Backdrop { width: t.width as usize, height: t.height as usize, color: t.color.clone() }
    }

    fn at(&self, x: f32, y: f32) -> [f32; 4] {
        let (x, y) = (x.clamp(0.0, self.width as f32 - 1.0), y.clamp(0.0, self.height as f32 - 1.0));
        let (x0, y0) = (x as usize, y as usize);
        let (x1, y1) = ((x0 + 1).min(self.width - 1), (y0 + 1).min(self.height - 1));
        let (fx, fy) = (x - x0 as f32, y - y0 as f32);
        let texel = |x: usize, y: usize| self.color[y * self.width + x];
        let (a, b, c, d) = (texel(x0, y0), texel(x1, y0), texel(x0, y1), texel(x1, y1));
        std::array::from_fn(|k| {
            let top = a[k] + (b[k] - a[k]) * fx;
            let bottom = c[k] + (d[k] - c[k]) * fx;
            top + (bottom - top) * fy
        })
    }

    fn blurred(&self, x: f32, y: f32, radius: f32) -> [f32; 4] {
        if radius < 0.5 {
            return self.at(x, y);
        }
        let mut sum = [0.0f32; 4];
        for i in 0..FROST_TAPS {
            let r = radius * ((i as f32 + 0.5) / FROST_TAPS as f32).sqrt();
            let (sin, cos) = (i as f32 * GOLDEN_ANGLE).sin_cos();
            let c = self.at(x + cos * r, y + sin * r);
            for k in 0..4 {
                sum[k] += c[k];
            }
        }
        sum.map(|v| v / FROST_TAPS as f32)
    }
}

pub(crate) struct Glass {
    pub normal: [f32; 3],
    pub tint: [f32; 3],
    pub roughness: f32,
    pub surface: [f32; 3],
    pub facing: f32,
}

fn rotate(m: &[[f32; 4]; 4], v: [f32; 3]) -> [f32; 3] {
    [0, 1, 2].map(|r| m[r][0] * v[0] + m[r][1] * v[1] + m[r][2] * v[2])
}

pub(crate) fn blend(s: &Scene, m: &Material, g: &Glass, back: &Backdrop, pixel: [usize; 2], under: [f32; 4]) -> [f32; 4] {
    let fresnel = 0.04 + 0.96 * (1.0 - g.facing).clamp(0.0, 1.0).powi(5);
    let cover = (1.0 - m.transmission) + m.transmission * fresnel;
    let through = 1.0 - cover;
    let n = rotate(&s.view, g.normal);
    let reach = back.height as f32;
    let (x, y) = (pixel[0] as f32, pixel[1] as f32);
    let bent = back.blurred(x - n[0] * BEND * reach, y - n[1] * BEND * reach, g.roughness * FROST * reach);
    let straight = back.at(x, y);
    let behind: [f32; 4] = std::array::from_fn(|k| (under[k] + bent[k] - straight[k]).max(0.0));
    let alpha = behind[3].min(1.0);
    let absorbed = 1.0 - dot(g.tint, [0.2126, 0.7152, 0.0722]).clamp(0.0, 1.0);
    let film = through * (1.0 - alpha) * absorbed * FILM;
    let mut out: [f32; 4] = [0.0; 4];
    for c in 0..3 {
        out[c] = g.surface[c] + g.tint[c] * (through * behind[c] + film);
    }
    out[3] = (cover + through * alpha + film).max(out[0].max(out[1]).max(out[2])).min(1.0);
    std::array::from_fn(|k| under[k] + (out[k] - under[k]) * m.opacity)
}
