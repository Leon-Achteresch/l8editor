use l8engine_project::{Comp, ItemId, Layer, LayerId, LayerSource, Project};
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::values::Values;

const NAMES: [&str; 3] = ["untertitel", "subtitle", "caption"];
const MOST: usize = 200;

fn is_cue(layer: &Layer) -> bool {
    let name = layer.name.to_lowercase();
    let numbered = |start: &&str| name.strip_prefix(*start).is_some_and(|rest| rest.trim().parse::<u32>().is_ok());
    matches!(layer.source, LayerSource::Text) && NAMES.iter().any(|start| numbered(&start))
}

fn shown(comp: &Comp) -> impl Iterator<Item = &Layer> {
    comp.layers.iter().filter(|layer| is_cue(layer) && layer.out_point > Tick::ZERO && layer.in_point < comp.duration)
}

pub fn replaced(project: &Project, comp: ItemId, values: &Values) -> (Vec<LayerId>, usize) {
    let spans: Vec<[f64; 2]> = values.list("cues").iter().map(|row| [row.number("start"), row.number("end")]).collect();
    let covered = |layer: &Layer| {
        let [from, to] = [layer.in_point, layer.out_point].map(Tick::seconds);
        spans.iter().any(|[start, end]| end.min(to) - start.max(from.max(0.0)) > (to - from.max(0.0)) / 2.0)
    };
    let (taken, left): (Vec<&Layer>, Vec<&Layer>) =
        project.comp(comp).into_iter().flat_map(shown).filter(|layer| layer.switches.video).partition(|layer| covered(layer));
    (taken.into_iter().map(|layer| layer.id).collect(), left.len())
}

pub fn cues(project: &Project, comp: ItemId) -> Option<Value> {
    let comp = project.comp(comp)?;
    let mut found: Vec<&Layer> = shown(comp).collect();
    found.sort_by_key(|layer| layer.in_point);
    let cues: Vec<Value> = found
        .into_iter()
        .take(MOST)
        .filter_map(|layer| {
            let source = layer.props.prop("text/sourceText")?;
            let text = source.value.as_text()?.text.split_whitespace().collect::<Vec<_>>().join(" ");
            let short: String = text.chars().take(400).collect();
            let seconds = |tick: Tick| (tick.seconds() * 1000.0).round() / 1000.0;
            (!short.is_empty())
                .then(|| json!({"text": short, "start": seconds(layer.in_point.max(Tick::ZERO)), "end": seconds(layer.out_point.min(comp.duration))}))
        })
        .collect();
    (!cues.is_empty()).then_some(Value::Array(cues))
}
