use super::input::{safe_area, seconds};
use l8engine_engine::Session;
use l8engine_engine::geom::{Mat4, Vec3};
use l8engine_engine::project::{Comp, ItemId, Layer, LayerSource};
use l8engine_engine::render::{EvalCtx, content_bounds};
use l8engine_engine::time::Tick;
use std::collections::BTreeMap;

const SAMPLES: usize = 24;
const MAX_BLOCKS: usize = 160;
const MAX_DEPTH: usize = 3;
const VISIBLE: f64 = 0.6;
const SMALLEST: f64 = 0.028;
const FRAME_SLACK: f64 = 0.01;
const SAFE_SLACK: f64 = 0.012;
const OVERLAP: f64 = 0.2;
const OVERLAP_SECONDS: f64 = 0.3;
const SHOWN_CHARS: usize = 28;
const TOUCHES: std::ops::Range<f64> = 0.05..0.85;
const LARGEST_GRAPHIC: f64 = 0.45;

pub type Bounds = [f64; 4];

#[derive(Clone, Debug)]
pub struct Sample {
    pub at: f64,
    pub bounds: Bounds,
    pub size: f64,
}

#[derive(Clone, Debug)]
pub struct Block {
    pub layer: u64,
    pub within: Option<u64>,
    pub text: String,
    pub made: bool,
    pub graphic: Option<u64>,
    pub step: f64,
    pub samples: Vec<Sample>,
    pub covered: Option<Covered>,
}

#[derive(Clone, Copy, Debug)]
pub struct Covered {
    pub share: f64,
    pub by: u64,
}

struct Walk<'a> {
    session: &'a Session,
    blocks: Vec<Block>,
}

struct Outer<'a> {
    context: EvalCtx<'a>,
    layer: &'a Layer,
}

fn context<'a>(session: &'a Session, id: ItemId, comp: &'a Comp, at: Tick) -> EvalCtx<'a> {
    EvalCtx { footage: Some(session.footage.as_ref()), expr: session.expr.as_deref(), ..EvalCtx::new(&session.project, id, comp, at) }
}

fn descend<'a>(session: &'a Session, root: (ItemId, &'a Comp), chain: &[&'a Layer], at: f64) -> Option<(Vec<Outer<'a>>, EvalCtx<'a>)> {
    let mut current = context(session, root.0, root.1, Tick::from_seconds_f64(at));
    let mut outer = Vec::new();
    for layer in chain {
        let LayerSource::Comp { item } = layer.source else { return None };
        let inner = context(session, item, session.project.comp(item)?, current.nested_time(layer));
        outer.push(Outer { context: std::mem::replace(&mut current, inner), layer });
    }
    Some((outer, current))
}

fn placed(bounds: Bounds, matrix: &Mat4) -> (Bounds, f64) {
    let corners = [[bounds[0], bounds[1]], [bounds[2], bounds[1]], [bounds[2], bounds[3]], [bounds[0], bounds[3]]].map(|[x, y]| matrix.apply(Vec3::from([x, y, 0.0])));
    let all = corners.iter().fold([f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY], |all, point| [all[0].min(point.x), all[1].min(point.y), all[2].max(point.x), all[3].max(point.y)]);
    let side = (corners[1].x - corners[0].x).hypot(corners[1].y - corners[0].y);
    (all, side / (bounds[2] - bounds[0]).max(1e-6))
}

impl<'a> Walk<'a> {
    fn sample(&self, root: (ItemId, &'a Comp), chain: &[&'a Layer], layer: &'a Layer, at: f64) -> Option<(Sample, String)> {
        let (outer, inner) = descend(self.session, root, chain, at)?;
        let own = layer.props.prop("text/sourceText")?;
        let value = inner.value(layer, own);
        let document = value.as_text()?;
        let mut opacity = inner.opacity(layer);
        let mut matrix = inner.world_matrix(layer);
        for step in outer.iter().rev() {
            opacity *= step.context.opacity(step.layer);
            matrix = step.context.world_matrix(step.layer) * matrix;
        }
        if opacity < VISIBLE {
            return None;
        }
        let bounds = content_bounds(&inner, layer).filter(|bounds| bounds.iter().all(|value| value.is_finite()) && bounds[2] > bounds[0])?;
        let (bounds, scale) = placed(bounds, &matrix);
        Some((Sample { at, bounds, size: document.size * scale }, document.text.clone()))
    }

    fn visit(&mut self, root: (ItemId, &'a Comp), chain: &mut Vec<&'a Layer>, comp: &'a Comp, (from, to): (f64, f64), shift: f64, made: bool) {
        for layer in comp.layers.iter().filter(|layer| layer.switches.video && !layer.switches.guide && !layer.is_3d()) {
            if self.blocks.len() >= MAX_BLOCKS {
                return;
            }
            let span = ((layer.in_point.seconds() + shift).max(from), (layer.out_point.seconds() + shift).min(to));
            if span.1 <= span.0 {
                continue;
            }
            match layer.source {
                LayerSource::Text => self.block(root, chain, (comp, layer), span, made),
                LayerSource::Comp { item } if chain.len() < MAX_DEPTH => {
                    let Some(inner) = self.session.project.comp(item) else { continue };
                    chain.push(layer);
                    self.visit(root, chain, inner, span, shift + layer.start_time.seconds(), made || inner.addon.is_some());
                    chain.pop();
                }
                _ => {}
            }
        }
    }

    fn graphic(&self, root: (ItemId, &'a Comp), chain: &[&'a Layer], (comp, text): (&'a Comp, &'a Layer), at: f64) -> Option<u64> {
        let (_, inner) = descend(self.session, root, chain, at)?;
        let bounds = |layer: &Layer| Some(placed(content_bounds(&inner, layer)?, &inner.world_matrix(layer)).0);
        let own = bounds(text)?;
        let size = |bounds: Bounds| (bounds[2] - bounds[0]).max(0.0) * (bounds[3] - bounds[1]).max(0.0);
        let frame = f64::from(comp.width) * f64::from(comp.height);
        let visible = |layer: &&Layer| matches!(layer.source, LayerSource::Shape) && layer.switches.video && !layer.is_3d() && layer.in_point <= inner.time && layer.out_point > inner.time && inner.opacity(layer) >= VISIBLE;
        let touches = |layer: &&Layer| bounds(layer).is_some_and(|other| size(other) < frame * LARGEST_GRAPHIC && TOUCHES.contains(&(meeting(own, other) / size(own).max(1.0))));
        comp.layers.iter().filter(visible).find(touches).map(|layer| layer.id.0)
    }

    fn block(&mut self, root: (ItemId, &'a Comp), chain: &[&'a Layer], (comp, layer): (&'a Comp, &'a Layer), (from, to): (f64, f64), made: bool) {
        let step = ((to - from) / SAMPLES as f64).max(1.0 / root.1.frame_rate.as_f64().max(1.0));
        let count = ((to - from) / step).round().max(1.0) as usize;
        let found: Vec<(Sample, String)> = (0..count).filter_map(|index| self.sample(root, chain, layer, from + step * (index as f64 + 0.5))).collect();
        let Some((_, text)) = found.last() else { return };
        let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
        if !text.is_empty() {
            let graphic = self.graphic(root, chain, (comp, layer), found[found.len() / 2].0.at);
            self.blocks.push(Block { graphic, layer: layer.id.0, within: chain.first().map(|layer| layer.id.0), text, made, step, samples: found.into_iter().map(|(sample, _)| sample).collect(), covered: None });
        }
    }
}

pub fn blocks(session: &Session, id: ItemId, comp: &Comp) -> Vec<Block> {
    let mut walk = Walk { session, blocks: Vec::new() };
    walk.visit((id, comp), &mut Vec::new(), comp, (0.0, comp.duration.seconds()), 0.0, false);
    walk.blocks
}

impl Block {
    pub fn name(&self) -> String {
        let short: String = self.text.chars().take(SHOWN_CHARS).collect();
        let within = self.within.map(|layer| format!(" in Ebene {layer}")).unwrap_or_default();
        format!("Ebene {}{within} „{short}“", self.layer)
    }

    pub fn from(&self) -> f64 {
        self.samples.first().map_or(0.0, |sample| (sample.at - self.step / 2.0).max(0.0))
    }

    pub fn seconds(&self) -> f64 {
        self.samples.len() as f64 * self.step
    }

    pub fn middle(&self) -> &Sample {
        &self.samples[self.samples.len() / 2]
    }

    fn mostly(&self, test: impl Fn(&Sample) -> bool) -> bool {
        self.samples.iter().filter(|sample| test(sample)).count() * 2 > self.samples.len()
    }

    fn size(&self) -> f64 {
        let mut sizes: Vec<f64> = self.samples.iter().map(|sample| sample.size).collect();
        sizes.sort_by(f64::total_cmp);
        sizes[sizes.len() / 2]
    }
}

pub fn reading_time(text: &str) -> f64 {
    (0.4 + 0.28 * text.split_whitespace().count() as f64).max(0.8)
}

fn beyond(bounds: Bounds, area: Bounds, slack: [f64; 2]) -> Option<String> {
    let sides = [
        ("links", area[0] - bounds[0] - slack[0]),
        ("oben", area[1] - bounds[1] - slack[1]),
        ("rechts", bounds[2] - area[2] - slack[0]),
        ("unten", bounds[3] - area[3] - slack[1]),
    ];
    let over: Vec<String> = sides.iter().filter(|(_, over)| *over > 0.0).map(|(side, over)| format!("{side} {} px", over.round().max(1.0))).collect();
    (!over.is_empty()).then(|| over.join(", "))
}

pub fn findings(blocks: &[Block], width: f64, height: f64) -> Vec<String> {
    let (frame, safe) = ([0.0, 0.0, width, height], safe_area(width, height));
    let slack = |share: f64| [width * share, height * share];
    let smallest = width.min(height) * SMALLEST;
    let mut out = Vec::new();
    for block in blocks.iter().filter(|block| !block.made) {
        let at = seconds(block.from());
        let outside = |area: Bounds, share: f64| block.mostly(|sample| beyond(sample.bounds, area, slack(share)).is_some()).then(|| beyond(block.middle().bounds, area, slack(share))).flatten();
        if let Some(over) = outside(frame, FRAME_SLACK) {
            out.push(format!("FEHLER {at} s {}: abgeschnitten ({over}). Kleiner setzen, umbrechen oder verschieben.", block.name()));
        } else if let Some(over) = outside(safe, SAFE_SLACK) {
            out.push(format!("FEHLER {at} s {}: außerhalb des sicheren Bereichs ({over}). Sicher ist x {}–{}, y {}–{}.", block.name(), safe[0].round(), safe[2].round(), safe[1].round(), safe[3].round()));
        }
        if block.size() < smallest {
            out.push(format!("FEHLER {at} s {}: Schrift {} px, mindestens {} px.", block.name(), block.size().round(), smallest.round()));
        }
        if let Some(Covered { share, by }) = block.covered {
            out.push(format!("FEHLER {} s {}: zu {:.0} % von Ebene {by} verdeckt. Schrift nach vorn holen oder verschieben.", seconds(block.middle().at), block.name(), share * 100.0));
        } else if let Some(graphic) = block.graphic {
            out.push(format!("HINWEIS {at} s {}: Die Grafik in Ebene {graphic} ragt in die Schrift. Mit look prüfen, Abstand schaffen.", block.name()));
        }
        let needed = reading_time(&block.text);
        if block.seconds() < needed * 0.9 {
            out.push(format!("FEHLER {at} s {}: {} s zu sehen, zum Lesen braucht es {} s.", block.name(), seconds(block.seconds()), seconds(needed)));
        }
    }
    out.extend(overlaps(blocks));
    out
}

fn meeting(a: Bounds, b: Bounds) -> f64 {
    let across = (a[2].min(b[2]) - a[0].max(b[0])).max(0.0);
    let down = (a[3].min(b[3]) - a[1].max(b[1])).max(0.0);
    across * down
}

fn shared(a: Bounds, b: Bounds) -> f64 {
    let size = |bounds: Bounds| ((bounds[2] - bounds[0]) * (bounds[3] - bounds[1])).max(1.0);
    meeting(a, b) / size(a).min(size(b))
}

fn overlaps(blocks: &[Block]) -> Vec<String> {
    let mut found: BTreeMap<(u64, u64), String> = BTreeMap::new();
    for (index, a) in blocks.iter().enumerate() {
        for b in blocks.iter().skip(index + 1).filter(|b| b.text != a.text && !(a.made && b.made && a.within == b.within)) {
            let near = |sample: &Sample| b.samples.iter().find(|other| (other.at - sample.at).abs() <= b.step.max(a.step) / 2.0);
            let hits: Vec<f64> = a.samples.iter().filter(|sample| near(sample).is_some_and(|other| shared(sample.bounds, other.bounds) > OVERLAP)).map(|sample| sample.at).collect();
            if let Some(first) = hits.first().filter(|_| hits.len() as f64 * a.step >= OVERLAP_SECONDS) {
                let pair = (a.within.unwrap_or(a.layer), b.within.unwrap_or(b.layer));
                found.entry(pair).or_insert_with(|| format!("FEHLER {} s {} und {} liegen übereinander.", seconds(*first), a.name(), b.name()));
            }
        }
    }
    found.into_values().collect()
}
