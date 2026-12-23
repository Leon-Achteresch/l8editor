//! How large a layer's own picture may get and how long drawing it may take, however far its
//! content reaches. Only a picture several times larger than the frame it is drawn into gets
//! coarser.

use kurbo::Rect;
pub use l8engine_effects::patience::{deadline, limited, out_of_time};
use web_time::Instant;

const REACH: f64 = 20_000.0;
const FRAMES_PER_PICTURE: f64 = 4.0;
const PICTURES_DRAWN: f64 = 8.0;
const PIXELS: (f64, f64) = (16e6, 64e6);
/// While a deadline guards against runaway content, e.g. from someone else in a shared project.
const PIXELS_IN_TIME: (f64, f64) = (4e6, 16e6);

#[derive(Clone, Copy)]
pub struct Limits {
    pixels: f64,
    deadline: Option<Instant>,
}

/// The part of `r` that is drawn at all.
pub fn within_reach(r: Rect) -> Rect {
    r.intersect(Rect::new(-REACH, -REACH, REACH, REACH))
}

fn area(r: Rect) -> f64 {
    r.width().max(0.0) * r.height().max(0.0)
}

impl Limits {
    /// The limits of a picture drawn into a frame of `width` × `height` at `scale`.
    pub fn new(width: u32, height: u32, scale: f64, deadline: Option<Instant>) -> Limits {
        let (least, most) = if deadline.is_some() { PIXELS_IN_TIME } else { PIXELS };
        Limits { pixels: (FRAMES_PER_PICTURE * f64::from(width) * f64::from(height) * scale * scale).clamp(least, most), deadline }
    }

    pub fn out_of_time(&self) -> bool {
        self.deadline.is_some_and(|deadline| Instant::now() >= deadline) || out_of_time()
    }

    fn fit(limit: f64, area: f64, s: f64) -> f64 {
        s * (limit / (area * s * s).max(1.0)).sqrt().min(1.0)
    }

    /// `s`, or the largest smaller scale at which a picture of `width` × `height` is affordable.
    pub fn frame(&self, width: u32, height: u32, s: f64) -> f64 {
        Self::fit(self.pixels, f64::from(width) * f64::from(height), s)
    }

    /// `s`, or the largest smaller scale at which one picture for each of `parts` is affordable.
    pub fn each(&self, parts: impl Iterator<Item = Rect>, s: f64) -> f64 {
        Self::fit(self.pixels, parts.map(within_reach).map(area).sum(), s)
    }

    /// `s`, or the largest smaller scale at which one picture around all `parts`, each painted
    /// on its own, is affordable.
    pub fn around(&self, parts: impl Iterator<Item = Rect>, s: f64) -> f64 {
        let (mut whole, mut drawn): (Option<Rect>, f64) = (None, 0.0);
        for part in parts.map(within_reach) {
            drawn += area(part);
            whole = Some(whole.map_or(part, |known| known.union(part)));
        }
        Self::fit(self.pixels, whole.map_or(0.0, area), s).min(Self::fit(PICTURES_DRAWN * self.pixels, drawn, s))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ordinary_content_keeps_its_scale_and_runaway_content_gets_coarser() {
        let huge = Rect::new(-1e18, -1e18, 1e18, 1e18);
        for deadline in [None, Some(Instant::now())] {
            for (width, height) in [(320, 180), (1920, 1080), (7680, 4320)] {
                let limits = Limits::new(width, height, 1.0, deadline);
                let frame = Rect::new(0.0, 0.0, 1920.0, 1080.0);
                assert_eq!(limits.around([frame].into_iter(), 1.0), 1.0);
                assert_eq!(limits.around(vec![Rect::new(0.0, 0.0, 80.0, 100.0); 2000].into_iter(), 1.0), 1.0);
                assert_eq!(limits.each(vec![Rect::new(0.0, 0.0, 300.0, 300.0); 40].into_iter(), 1.0), 1.0);
                assert_eq!(limits.frame(30_000, 30_000, 0.05), 0.05);
                assert!((40_000.0 * limits.around([huge].into_iter(), 1.0)).powi(2) <= limits.pixels * 1.01);
                assert!(100.0 * (40_000.0 * limits.around(vec![huge; 100].into_iter(), 1.0)).powi(2) <= PICTURES_DRAWN * limits.pixels * 1.01);
                assert!(100.0 * (40_000.0 * limits.each(vec![huge; 100].into_iter(), 1.0)).powi(2) <= limits.pixels * 1.01);
                assert!((30_000.0 * limits.frame(30_000, 30_000, 1.0)).powi(2) <= limits.pixels * 1.01);
            }
        }
        let export = Limits::new(7680, 4320, 1.0, None);
        assert_eq!((export.frame(7680, 4320, 1.0), export.around([Rect::new(0.0, 0.0, 7680.0, 4320.0)].into_iter(), 1.0)), (1.0, 1.0));
    }
}
