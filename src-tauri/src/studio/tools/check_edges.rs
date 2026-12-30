use super::cuts::{bounds_in_comp, fills};
use super::input::seconds;
use l8engine_engine::Session;
use l8engine_engine::project::{Comp, ItemId, Layer, LayerSource};
use l8engine_engine::render::EvalCtx;
use l8engine_engine::time::Tick;
use std::collections::{BTreeMap, HashMap, HashSet};

const STEP: f64 = 0.1;
const MOST_SAMPLES: f64 = 600.0;
const MOST_SCENES: usize = 40;
const OPAQUE: f64 = 0.98;
const FULL_SIZE: f64 = 0.95;
const NEARLY: f64 = 0.8;
const SLACK: f64 = 1.0;
const MOVED: f64 = 4.0;
const SHORTEST: f64 = 0.2;
const ENTRANCE: f64 = 0.5;

#[derive(Clone, Copy, PartialEq)]
enum Behind {
    Nothing,
    Color,
}

struct Gap {
    from: f64,
    to: f64,
    worst: [f64; 4],
    behind: Behind,
}

struct Look<'a> {
    layer: &'a Layer,
    sides: [f64; 4],
    share: f64,
}

struct Scene<'a> {
    session: &'a Session,
    id: ItemId,
    comp: &'a Comp,
    name: Option<&'a str>,
    see_through: HashMap<u64, bool>,
}

fn open_sides(bounds: [f64; 4], width: f64, height: f64) -> [f64; 4] {
    [bounds[0], bounds[1], width - bounds[2], height - bounds[3]].map(|gap| gap.max(0.0))
}

fn widest(sides: [f64; 4]) -> f64 {
    sides.into_iter().fold(0.0, f64::max)
}

fn is_picture(layer: &Layer) -> bool {
    matches!(layer.source, LayerSource::Comp { .. } | LayerSource::Footage { .. })
}

impl<'a> Scene<'a> {
    fn size(&self) -> (f64, f64) {
        (f64::from(self.comp.width), f64::from(self.comp.height))
    }

    fn is_see_through(&mut self, layer: &Layer) -> bool {
        let LayerSource::Comp { item } = layer.source else { return false };
        let session = self.session;
        let opaque = || session.project.comp(item).is_some_and(|inner| inner.layers.iter().any(|layer| fills(session, (item, inner), layer, 1)));
        self.comp.layers.len() > 1 && *self.see_through.entry(item.0).or_insert_with(|| !opaque())
    }

    fn large(&mut self, context: &EvalCtx, layer: &'a Layer) -> Option<Look<'a>> {
        let (width, height) = self.size();
        let shape = matches!(layer.source, LayerSource::Shape);
        let source = context.source_size(layer);
        let full = f64::from(source.0) >= width * FULL_SIZE && f64::from(source.1) >= height * FULL_SIZE;
        let ground = matches!(layer.source, LayerSource::Comp { .. } | LayerSource::Footage { .. } | LayerSource::Solid { .. }) && full;
        if !(ground || shape) || layer.switches.adjustment || context.opacity(layer) < OPAQUE || self.is_see_through(layer) {
            return None;
        }
        let sides = open_sides(bounds_in_comp(context, layer)?, width, height);
        let share = ((width - sides[0] - sides[2]) / width).max(0.0) * ((height - sides[1] - sides[3]) / height).max(0.0);
        (share >= NEARLY || ground).then_some(Look { layer, sides, share })
    }

    fn gaps(&mut self) -> Vec<String> {
        let (session, id, comp) = (self.session, self.id, self.comp);
        let length = comp.duration.seconds();
        let step = STEP.max(length / MOST_SAMPLES);
        let (mut gaps, mut least): (BTreeMap<u64, Gap>, HashMap<u64, f64>) = Default::default();
        for index in 0..(length / step) as usize {
            let at = index as f64 * step;
            let time = Tick::from_seconds_f64(at);
            let context = EvalCtx { footage: Some(session.footage.as_ref()), expr: session.expr.as_deref(), ..EvalCtx::new(&session.project, id, comp, time) };
            let visible = |layer: &&Layer| layer.switches.video && !layer.switches.guide && !layer.is_3d() && layer.in_point <= time && layer.out_point > time;
            let looks: Vec<Look> = comp.layers.iter().filter(visible).filter_map(|layer| self.large(&context, layer)).collect();
            let Some(front) = looks.iter().position(|look| look.share >= NEARLY) else { continue };
            let (look, others) = (&looks[front], looks.iter().enumerate().filter(|(index, _)| *index != front).map(|(_, look)| look));
            let layer = look.layer;
            let known = least.entry(layer.id.0).or_insert(f64::INFINITY);
            *known = known.min(widest(look.sides));
            let crossing = is_picture(layer) && others.clone().any(|other| is_picture(other.layer));
            if crossing || widest(look.sides) <= SLACK {
                continue;
            }
            let colored = looks[front + 1..].iter().any(|behind| widest(behind.sides) <= SLACK);
            let settled = at >= layer.in_point.seconds() + ENTRANCE && at <= layer.out_point.seconds() - ENTRANCE;
            if colored && !(settled && is_picture(layer)) {
                continue;
            }
            let behind = if colored { Behind::Color } else { Behind::Nothing };
            let gap = gaps.entry(layer.id.0).or_insert(Gap { from: at, to: at, worst: [0.0; 4], behind });
            gap.to = at + step;
            gap.worst = [0, 1, 2, 3].map(|side| gap.worst[side].max(look.sides[side]));
        }
        let moves = |layer: u64, gap: &Gap| widest(gap.worst) - least.get(&layer).copied().unwrap_or_default() > MOVED;
        let is_shape = |id: u64| comp.layers.iter().any(|layer| layer.id.0 == id && matches!(layer.source, LayerSource::Shape));
        let shown = gaps.iter().filter(|(layer, gap)| gap.to - gap.from >= SHORTEST && ((gap.behind == Behind::Nothing && !is_shape(**layer)) || moves(**layer, gap)));
        shown.map(|(layer, gap)| self.told(*layer, gap)).collect()
    }

    fn told(&self, layer: u64, gap: &Gap) -> String {
        let (width, height) = self.size();
        let names = ["links", "oben", "rechts", "unten"];
        let sides: Vec<String> = names.iter().zip(gap.worst).filter(|(_, side)| *side > SLACK).map(|(name, side)| format!("{name} {} px", side.ceil())).collect();
        let more = (gap.worst[0].max(gap.worst[2]) / width).max(gap.worst[1].max(gap.worst[3]) / height) * 200.0;
        let place = self.name.map(|name| format!(" in „{name}“")).unwrap_or_default();
        let seen = if gap.behind == Behind::Color { "am Rand ist ein Farbstreifen zu sehen" } else { "der Rand ist zu sehen" };
        format!("FEHLER {}–{} s Ebene {layer}{place}: deckt das Bild nicht, {seen} ({}). Die Ebene {} % größer skalieren.", seconds(gap.from), seconds(gap.to), sides.join(", "), more.ceil() + 1.0)
    }
}

pub fn findings(session: &Session, id: ItemId, comp: &Comp) -> Vec<String> {
    let (mut seen, mut open, mut out) = (HashSet::from([id]), vec![(id, None)], Vec::new());
    while let Some((id, name)) = open.pop() {
        let Some(comp) = (if name.is_none() { Some(comp) } else { session.project.comp(id) }) else { continue };
        out.extend(Scene { session, id, comp, name, see_through: HashMap::new() }.gaps());
        for layer in comp.layers.iter().filter(|layer| layer.switches.video) {
            let LayerSource::Comp { item } = layer.source else { continue };
            let made = session.project.comp(item).is_none_or(|inner| inner.addon.is_some());
            if !made && seen.len() < MOST_SCENES && seen.insert(item) {
                open.push((item, session.project.item(item).map(|item| item.name.as_str())));
            }
        }
    }
    out
}
