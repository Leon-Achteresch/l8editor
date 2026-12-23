//! What a preview with a deadline may hold (see [`l8engine_effects::patience`]). A larger picture
//! gives the preview up; without a deadline every picture is drawn as asked.

pub use l8engine_effects::patience::{deadline, due, exceeds, helping, limited, out_of_time, under};

pub(crate) const MAX_PIXELS: f64 = 100e6;

/// `s`, or a scale that costs nothing once a picture of `area` at `s` made the preview give up.
pub(crate) fn affordable(area: f64, s: f64) -> f64 {
    if exceeds(area * s * s, MAX_PIXELS) { 1e-3 } else { s }
}
