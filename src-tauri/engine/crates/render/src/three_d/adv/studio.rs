use std::sync::OnceLock;

use super::scene::{Prefiltered, prefilter};
use super::shade::{cross, dot, equirect_dir, norm};

pub const LOOKS: [&str; 6] = ["Default", "Studio", "Daylight", "Sunset", "Neon", "Spotlight"];

const WIDTH: u32 = 128;
const HEIGHT: u32 = 64;

struct Softbox {
    dir: [f32; 3],
    half: [f32; 2],
    color: [f32; 3],
}

struct Look {
    top: [f32; 3],
    horizon: [f32; 3],
    floor: [f32; 3],
    boxes: &'static [Softbox],
}

const STUDIO: Look = Look {
    top: [0.42, 0.43, 0.46],
    horizon: [0.2, 0.2, 0.22],
    floor: [0.07, 0.07, 0.08],
    boxes: &[
        Softbox { dir: [-0.65, -0.75, -0.75], half: [0.42, 0.28], color: [4.6, 4.5, 4.3] },
        Softbox { dir: [0.95, -0.25, -0.45], half: [0.12, 0.6], color: [2.6, 2.7, 3.0] },
        Softbox { dir: [0.25, -0.85, 0.8], half: [0.6, 0.12], color: [3.4, 3.4, 3.6] },
        Softbox { dir: [0.28, -0.12, -1.0], half: [0.34, 0.2], color: [0.75, 0.75, 0.78] },
    ],
};

const DAYLIGHT: Look = Look {
    top: [0.62, 0.78, 1.05],
    horizon: [0.95, 0.96, 0.98],
    floor: [0.42, 0.4, 0.37],
    boxes: &[Softbox { dir: [-0.45, -0.9, -0.6], half: [0.22, 0.22], color: [7.5, 7.0, 6.2] }],
};

const SUNSET: Look = Look {
    top: [0.16, 0.13, 0.34],
    horizon: [1.5, 0.58, 0.24],
    floor: [0.12, 0.07, 0.08],
    boxes: &[
        Softbox { dir: [0.85, -0.18, -0.55], half: [0.2, 0.2], color: [9.0, 4.2, 1.5] },
        Softbox { dir: [-0.8, -0.5, -0.4], half: [0.4, 0.5], color: [0.5, 0.35, 0.95] },
    ],
};

const NEON: Look = Look {
    top: [0.05, 0.04, 0.12],
    horizon: [0.09, 0.05, 0.17],
    floor: [0.02, 0.02, 0.04],
    boxes: &[
        Softbox { dir: [-0.95, -0.15, -0.45], half: [0.13, 0.8], color: [6.0, 0.5, 4.2] },
        Softbox { dir: [0.95, -0.15, -0.45], half: [0.13, 0.8], color: [0.4, 3.6, 6.4] },
        Softbox { dir: [0.0, -0.95, -0.1], half: [0.7, 0.1], color: [1.6, 1.0, 3.2] },
    ],
};

const SPOTLIGHT: Look = Look {
    top: [0.05, 0.05, 0.055],
    horizon: [0.025, 0.025, 0.03],
    floor: [0.008, 0.008, 0.01],
    boxes: &[
        Softbox { dir: [-0.55, -0.95, -0.35], half: [0.24, 0.16], color: [8.5, 8.1, 7.4] },
        Softbox { dir: [0.85, -0.3, 0.75], half: [0.08, 0.7], color: [3.2, 3.5, 4.2] },
    ],
};

fn smooth(edge: f32, soft: f32, x: f32) -> f32 {
    let t = ((edge + soft - x) / (2.0 * soft)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

fn radiance(look: &Look, dir: [f32; 3]) -> [f32; 3] {
    let up = -dir[1];
    let (from, to, k) = if up >= 0.0 { (look.horizon, look.top, up.powf(0.6)) } else { (look.horizon, look.floor, (-up).powf(0.35)) };
    let mut out = [0, 1, 2].map(|c| from[c] + (to[c] - from[c]) * k);
    for b in look.boxes {
        let axis = norm(b.dir);
        let along = dot(dir, axis);
        if along <= 0.05 {
            continue;
        }
        let right = norm(cross([0.0, 1.0, 0.0], axis));
        let down = cross(axis, right);
        let (x, y) = ((dot(dir, right) / along).atan().abs(), (dot(dir, down) / along).atan().abs());
        let weight = smooth(b.half[0], 0.05, x) * smooth(b.half[1], 0.05, y);
        for c in 0..3 {
            out[c] += b.color[c] * weight;
        }
    }
    out
}

pub(crate) fn image(look: u32) -> Option<(u32, u32, Vec<[f32; 4]>)> {
    let look = match look {
        1 => &STUDIO,
        2 => &DAYLIGHT,
        3 => &SUNSET,
        4 => &NEON,
        5 => &SPOTLIGHT,
        _ => return None,
    };
    let data = (0..HEIGHT)
        .flat_map(|y| (0..WIDTH).map(move |x| (x, y)))
        .map(|(x, y)| {
            let c = radiance(look, equirect_dir((x as f32 + 0.5) / WIDTH as f32, (y as f32 + 0.5) / HEIGHT as f32, 0.0));
            [c[0], c[1], c[2], 1.0]
        })
        .collect();
    Some((WIDTH, HEIGHT, data))
}

pub(crate) fn prefiltered(look: u32) -> Option<&'static Prefiltered> {
    static CACHE: [OnceLock<Prefiltered>; LOOKS.len()] = [const { OnceLock::new() }; LOOKS.len()];
    let slot = CACHE.get(look as usize).filter(|_| look > 0)?;
    Some(slot.get_or_init(|| {
        let (w, h, data) = image(look).unwrap_or_else(super::scene::default_environment);
        prefilter(w, h, data)
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_look_is_finite_bright_and_distinct() {
        let mean = |look: u32| {
            let (_, _, data) = image(look).unwrap();
            assert!(data.iter().flatten().all(|v| v.is_finite() && *v >= 0.0));
            [0, 1, 2].map(|c| data.iter().map(|p| p[c]).sum::<f32>() / data.len() as f32)
        };
        let means: Vec<_> = (1..LOOKS.len() as u32).map(mean).collect();
        for (i, a) in means.iter().enumerate() {
            assert!(a.iter().sum::<f32>() > 0.05, "{} is black", LOOKS[i + 1]);
            for b in &means[i + 1..] {
                assert!(a.iter().zip(b).any(|(x, y)| (x - y).abs() > 0.02));
            }
        }
        assert!(image(0).is_none() && image(99).is_none());
        assert!(prefiltered(0).is_none() && prefiltered(99).is_none());
    }
}
