use std::collections::HashMap;

use skrifa::instance::LocationRef;
use skrifa::raw::TableProvider;
use skrifa::raw::tables::colr::{Colr, Paint};
use skrifa::{FontRef, GlyphId};

use crate::outlines::Meter;

const MOST_STEPS: u64 = 10_000;
const MOST_OPEN_LAYERS: usize = 8;
const DEEPEST: usize = 64;
const MOST_STOPS: u16 = 64;
const MOST_POINTS: u64 = 200_000;
const MOST_POINTS_AT_ONCE: u64 = 20_000;
const MOST_OUTLINE_WORK: u64 = 20_000_000;

#[derive(Clone, Copy, Default)]
struct Cost {
    steps: u64,
    points: u64,
    open_layers: usize,
}

impl Cost {
    fn fits(self) -> Option<Cost> {
        (self.steps <= MOST_STEPS && self.points <= MOST_POINTS && self.open_layers <= MOST_OPEN_LAYERS).then_some(self)
    }
}

struct Walk<'a> {
    font: FontRef<'a>,
    colr: Colr<'a>,
    outlines: Meter,
    known: HashMap<usize, Cost>,
}

pub fn steps(font: &FontRef<'_>, glyph: GlyphId) -> Option<u64> {
    let colr = font.colr().ok()?;
    let mut walk = Walk { font: font.clone(), colr: colr.clone(), outlines: Meter::new(MOST_POINTS, MOST_OUTLINE_WORK), known: HashMap::new() };
    if let Some((paint, _)) = colr.v1_base_glyph(glyph).ok().flatten() {
        return Some(walk.visit(&paint, 0)?.steps);
    }
    let layers = colr.v0_base_glyph(glyph).ok()??;
    let steps = layers.len() as u64;
    if steps > MOST_STEPS {
        return None;
    }
    for (glyph, _) in layers.filter_map(|layer| colr.v0_layer(layer).ok()) {
        walk.points(glyph.into())?;
    }
    Some(steps.max(1))
}

fn color_stops(paint: &Paint<'_>) -> Option<u16> {
    Some(match paint {
        Paint::LinearGradient(p) => p.color_line().ok()?.num_stops(),
        Paint::VarLinearGradient(p) => p.color_line().ok()?.num_stops(),
        Paint::RadialGradient(p) => p.color_line().ok()?.num_stops(),
        Paint::VarRadialGradient(p) => p.color_line().ok()?.num_stops(),
        Paint::SweepGradient(p) => p.color_line().ok()?.num_stops(),
        Paint::VarSweepGradient(p) => p.color_line().ok()?.num_stops(),
        _ => 0,
    })
}

impl<'a> Walk<'a> {
    fn visit(&mut self, paint: &Paint<'a>, depth: usize) -> Option<Cost> {
        let id = paint.offset_data().as_bytes().as_ptr() as usize;
        if let Some(&cost) = self.known.get(&id) {
            return Some(cost);
        }
        if depth > DEEPEST || self.known.len() as u64 > MOST_STEPS || color_stops(paint)? > MOST_STOPS {
            return None;
        }
        let (repeats, opened) = match paint {
            Paint::Glyph(_) => (2, 0),
            Paint::Composite(_) => (1, 2),
            _ => (1, 0),
        };
        let own_points = if let Paint::Glyph(p) = paint { self.points(p.glyph_id().into())? } else { 0 };
        let mut cost = Cost::default();
        for child in self.children(paint)? {
            let part = self.visit(&child, depth + 1)?;
            cost = Cost {
                steps: cost.steps.saturating_add(part.steps),
                points: cost.points.saturating_add(part.points),
                open_layers: cost.open_layers.max(part.open_layers),
            }
            .fits()?;
        }
        let cost = Cost {
            steps: cost.steps.saturating_mul(repeats).saturating_add(1),
            points: cost.points.saturating_mul(repeats).saturating_add(own_points),
            open_layers: cost.open_layers + opened,
        }
        .fits()?;
        self.known.insert(id, cost);
        Some(cost)
    }

    fn points(&mut self, glyph: GlyphId) -> Option<u64> {
        let before = self.outlines.points;
        self.outlines.add_glyph(&self.font, glyph, LocationRef::default())?;
        Some(self.outlines.points - before).filter(|&points| points <= MOST_POINTS_AT_ONCE)
    }

    fn children(&self, paint: &Paint<'a>) -> Option<Vec<Paint<'a>>> {
        let child = match paint {
            Paint::ColrLayers(p) => {
                let first = p.first_layer_index() as usize;
                return (first..first.checked_add(p.num_layers().into())?).map(|index| Some(self.colr.v1_layer(index).ok()?.0)).collect();
            }
            Paint::Composite(p) => return Some(vec![p.source_paint().ok()?, p.backdrop_paint().ok()?]),
            Paint::ColrGlyph(p) => return Some(vec![self.colr.v1_base_glyph(p.glyph_id().into()).ok()??.0]),
            Paint::Solid(_)
            | Paint::VarSolid(_)
            | Paint::LinearGradient(_)
            | Paint::VarLinearGradient(_)
            | Paint::RadialGradient(_)
            | Paint::VarRadialGradient(_)
            | Paint::SweepGradient(_)
            | Paint::VarSweepGradient(_) => return Some(vec![]),
            Paint::Glyph(p) => p.paint(),
            Paint::Transform(p) => p.paint(),
            Paint::VarTransform(p) => p.paint(),
            Paint::Translate(p) => p.paint(),
            Paint::VarTranslate(p) => p.paint(),
            Paint::Scale(p) => p.paint(),
            Paint::VarScale(p) => p.paint(),
            Paint::ScaleAroundCenter(p) => p.paint(),
            Paint::VarScaleAroundCenter(p) => p.paint(),
            Paint::ScaleUniform(p) => p.paint(),
            Paint::VarScaleUniform(p) => p.paint(),
            Paint::ScaleUniformAroundCenter(p) => p.paint(),
            Paint::VarScaleUniformAroundCenter(p) => p.paint(),
            Paint::Rotate(p) => p.paint(),
            Paint::VarRotate(p) => p.paint(),
            Paint::RotateAroundCenter(p) => p.paint(),
            Paint::VarRotateAroundCenter(p) => p.paint(),
            Paint::Skew(p) => p.paint(),
            Paint::VarSkew(p) => p.paint(),
            Paint::SkewAroundCenter(p) => p.paint(),
            Paint::VarSkewAroundCenter(p) => p.paint(),
        };
        Some(vec![child.ok()?])
    }
}
