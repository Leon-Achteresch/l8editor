use l8engine_keyframe::{TextDoc, Value as KV};
use l8engine_project::build::{self, Ids};
use l8engine_project::{Expression, Layer, Node, PropGroup};
use l8engine_text::selectors::BasedOn;
use l8engine_time::Tick;
use serde_json::{Map, Value, json};

use super::catalog::{Amount, Mode, Order, Preset, Selector, TextBlock, TrackKey, Unit};
use super::compose::{Clock, Step, keyframes, repeat, schedule};
use super::curve::{Knot, Shape, expand};
use super::{Options, Span};
use crate::commands::text_anim::{add_props, json_value};

const RAMP_UP: u32 = 1;
const RAMP_DOWN: u32 = 2;
const SMOOTH: u32 = 5;
const SETTLE: f64 = 65.0;
const LIFT_OFF: f64 = 10.0;

pub fn document(layer: &Layer, at: Tick) -> Option<TextDoc> {
    match layer.props.prop("text/sourceText")?.value_at(at) {
        KV::Text(doc) => Some(*doc),
        _ => None,
    }
}

fn based_on(unit: Unit) -> BasedOn {
    match unit {
        Unit::Character => BasedOn::CharactersExcludingSpaces,
        Unit::Word => BasedOn::Words,
        Unit::Line => BasedOn::Lines,
    }
}

fn scaled(name: &str, raw: &[f64], size: f64, strength: f64) -> Vec<f64> {
    match name {
        "position" => raw.iter().map(|v| v * size * strength).collect(),
        "blur" | "tracking" | "strokeWidth" | "lineSpacing" => raw.iter().map(|v| (v * size * strength * 1000.0).round() / 1000.0).collect(),
        "rotation" | "skew" => raw.iter().map(|v| v * strength).collect(),
        "scale" => raw.iter().map(|v| (100.0 + (v - 100.0) * strength).max(0.0)).collect(),
        _ => raw.to_vec(),
    }
}

fn numbers(value: &Value) -> Vec<f64> {
    match value {
        Value::Array(list) => list.iter().filter_map(Value::as_f64).collect(),
        other => other.as_f64().into_iter().collect(),
    }
}

struct Sweep {
    window: f64,
    lead: f64,
    order: Order,
}

fn sweep_knots(block: &TextBlock, mode: Mode, sweep: &Sweep, options: &Options) -> Vec<Knot> {
    let (from, to) = match sweep.order {
        Order::Backward => (100.0, -sweep.window),
        _ => (-sweep.window, 100.0),
    };
    let trailing = (block.lag > 0.0) == (mode != Mode::Out);
    let (begin, end) = if trailing && sweep.lead > 0.0 { (sweep.lead, 1.0) } else { (0.0, 1.0 - sweep.lead) };
    let keys = [TrackKey::Plain(begin, Amount::One(from)), TrackKey::Plain(end, Amount::One(to))];
    expand(&keys, options.ease.monotone(), mode, options.strength)
}

fn assign(group: &mut PropGroup, path: &str, value: &Value) {
    if let Some(property) = group.prop_mut(path)
        && let Some(next) = json_value(value, &property.value)
    {
        property.value = next;
    }
}

fn animate(group: &mut PropGroup, path: &str, steps: Vec<Step>, clock: &Clock) {
    if let Some(property) = group.prop_mut(path) {
        let like = property.value.clone();
        let steps = clock.localize(steps);
        if let Some(first) = steps.first() {
            property.value = like.with_components(&first.value);
        }
        property.keys = keyframes(&like, &steps, property.spatial, false);
    }
}

fn steps_for(knots: &[Knot], mode: Mode, span: &Span, clock: &Clock) -> Vec<Step> {
    if mode == Mode::Loop { repeat(knots, span.from, span.period, span.to, clock.rate, false).0 } else { schedule(knots, span.from, span.to, clock.rate) }
}

pub fn apply(ids: &mut Ids, layer: &mut Layer, preset: &Preset, options: &Options, span: &Span, clock: &Clock) -> Vec<u64> {
    let Some(doc) = document(layer, layer.layer_time(span.from)) else { return vec![] };
    let layout = l8engine_text::layout_doc(&doc);
    let based = based_on(options.unit);
    let units = layout.units(based).max(1);
    let stagger = options.stagger.clamp(0.0, 1.0);
    let spread = if units == 1 { 100.0 } else { 100.0 - 88.0 * stagger };
    let three_d = layer.props.prop("text/perChar3d").is_some_and(|p| p.value.as_bool());
    let turns = preset.text.iter().any(|b| b.set.contains_key("scale") || b.set.contains_key("rotation") || b.set.contains_key("skew"));
    if turns {
        group_anchor(layer, options.unit);
    }
    let lag = preset.text.iter().map(|b| b.lag).fold(0.0, f64::max);
    let Some(animators) = layer.props.group_mut("text/animators") else { return vec![] };
    let mut created = Vec::new();
    for block in &preset.text {
        let name = format!("{} · {}", preset.name, block.name);
        let mut animator = build::text_animator(ids, &name, vec![]);
        fill_properties(ids, &mut animator, block, preset, options, span, clock, &doc, three_d);
        let order = block.order.unwrap_or(options.order);
        let window = block.window.map_or(spread, |w| w * 100.0);
        let lead = lag * window / (100.0 + window);
        let sweep = Sweep { window, lead, order };
        if let Some(selectors) = animator.sub_mut("selectors") {
            fill_selectors(ids, selectors, block, preset.mode, &sweep, options, span, clock, based);
        }
        created.push(animator.uid);
        animators.children.push(animator.into());
    }
    created
}

fn group_anchor(layer: &mut Layer, unit: Unit) {
    let grouping = match unit {
        Unit::Character => 0,
        Unit::Word => 1,
        Unit::Line => 2,
    };
    let Some(more) = layer.props.group_mut("text/moreOptions") else { return };
    if let Some(property) = more.get_mut("anchorGrouping") {
        property.value = KV::Enum(grouping);
    }
    if let Some(property) = more.get_mut("groupingAlignment")
        && property.keys.is_empty()
        && property.value.components().iter().all(|v| *v == 0.0)
    {
        property.value = KV::Vec2([0.0, -35.0]);
    }
}

#[allow(clippy::too_many_arguments)]
fn fill_properties(
    ids: &mut Ids,
    animator: &mut PropGroup,
    block: &TextBlock,
    preset: &Preset,
    options: &Options,
    span: &Span,
    clock: &Clock,
    doc: &TextDoc,
    three_d: bool,
) {
    let size = doc.size;
    let mut values: Vec<(String, Value)> = Vec::new();
    if let Some(travel) = block.travel {
        let direction = options.direction.map_or([0.0, 1.0], super::catalog::Direction::vector);
        let at = direction.map(|axis| axis * travel * size * options.strength);
        values.push(("position".into(), json!([at[0], at[1], 0.0])));
    }
    for (name, raw) in &block.set {
        let value = match raw {
            Value::Array(_) | Value::Number(_) => {
                let list = scaled(name, &numbers(raw), size, options.strength);
                match list.as_slice() {
                    [one] => json!(one),
                    many => json!(many),
                }
            }
            Value::String(token) if token == "$fill" => json!(doc.fill),
            other => other.clone(),
        };
        values.push((name.clone(), value));
    }
    for name in block.keys.keys() {
        if !values.iter().any(|(known, _)| known == name) {
            values.push((name.clone(), Value::Null));
        }
    }
    for (name, _) in &values {
        add_props(ids, animator, name, three_d);
    }
    let Some(properties) = animator.sub_mut("properties") else { return };
    for (name, value) in &values {
        if let (Some(rotation), Some(direction)) = (value.as_f64().filter(|_| name == "rotation" || name == "skew"), options.direction)
            && block.travel.is_some()
        {
            assign(properties, name, &json!(rotation * direction.turn()));
        } else {
            assign(properties, name, value);
        }
    }
    for (name, keys) in &block.keys {
        let mut knots = expand(keys, options.ease.monotone(), preset.mode, options.strength);
        for knot in &mut knots {
            knot.value = scaled(name, &knot.value, size, options.strength);
            if name == "scale" {
                knot.value.resize(3, 100.0);
            }
        }
        animate(properties, name, steps_for(&knots, preset.mode, span, clock), clock);
    }
}

#[allow(clippy::too_many_arguments)]
fn fill_selectors(
    ids: &mut Ids,
    selectors: &mut PropGroup,
    block: &TextBlock,
    mode: Mode,
    sweep: &Sweep,
    options: &Options,
    span: &Span,
    clock: &Clock,
    based: BasedOn,
) {
    if block.selector == Selector::All && block.wiggle.is_none() {
        selectors.children.clear();
        return;
    }
    let basis = match based {
        BasedOn::Characters => 0,
        BasedOn::CharactersExcludingSpaces => 1,
        BasedOn::Words => 2,
        BasedOn::Lines => 3,
    };
    let line = |from: f64, to: f64| {
        let keys = [TrackKey::Plain(0.0, Amount::One(from)), TrackKey::Plain(1.0, Amount::One(to))];
        steps_for(&expand(&keys, options.ease.monotone(), mode, 1.0), mode, span, clock)
    };
    let Some(Node::Group(range)) = selectors.children.first_mut() else { return };
    assign(range, "advanced/basedOn", &json!(basis));
    match block.selector {
        Selector::Sweep | Selector::Bump => {
            let bump = block.selector == Selector::Bump;
            let shape = match (bump, mode == Mode::Out, sweep.order == Order::Backward) {
                (true, ..) => SMOOTH,
                (false, false, false) | (false, true, true) => RAMP_UP,
                _ => RAMP_DOWN,
            };
            assign(range, "end", &json!(sweep.window));
            assign(range, "advanced/shape", &json!(shape));
            if !bump {
                assign(range, "advanced/easeLow", &json!(SETTLE));
                assign(range, "advanced/easeHigh", &json!(LIFT_OFF));
            }
            assign(range, "advanced/randomize", &json!(sweep.order == Order::Random));
            let knots = sweep_knots(block, mode, sweep, options);
            animate(range, "offset", steps_for(&knots, mode, span, clock), clock);
        }
        Selector::Type => {
            assign(range, "advanced/smoothness", &json!(0));
            let steps = if mode == Mode::Out { line(100.0, 0.0) } else { line(0.0, 100.0) };
            let steps = steps.into_iter().map(|s| Step { next: if s.next == Shape::Hold { Shape::Hold } else { Shape::Linear }, ..s }).collect();
            animate(range, "start", steps, clock);
        }
        Selector::Center => {
            let (open, shut) = (line(50.0, 0.0), line(50.0, 100.0));
            let (closing, parting) = (line(0.0, 50.0), line(100.0, 50.0));
            if let Some(mut middle) = build::text_selector(ids, "range", "Range Selector 2") {
                assign(&mut middle, "advanced/basedOn", &json!(basis));
                assign(&mut middle, "advanced/mode", &json!(1));
                let (start, end) = if mode == Mode::Out { (closing, parting) } else { (open, shut) };
                animate(&mut middle, "start", start, clock);
                animate(&mut middle, "end", end, clock);
                selectors.children.push(middle.into());
            }
        }
        Selector::All => {}
    }
    if let Some(Node::Group(range)) = selectors.children.first_mut() {
        write_all(range, "advanced/", &block.advanced);
    }
    if let Some(wiggle) = &block.wiggle
        && let Some(mut selector) = build::text_selector(ids, "wiggly", "Wiggly Selector 1")
    {
        assign(&mut selector, "basedOn", &json!(basis));
        write_all(&mut selector, "", wiggle);
        selectors.children.push(selector.into());
    }
}

fn write_all(group: &mut PropGroup, prefix: &str, values: &Map<String, Value>) {
    for (path, value) in values {
        assign(group, &format!("{prefix}{path}"), value);
    }
}

#[derive(Debug, PartialEq)]
pub struct Figure {
    pub prefix: String,
    pub suffix: String,
    pub value: f64,
    pub decimals: usize,
    pub decimal_mark: char,
    pub group_mark: Option<char>,
}

fn is_mark(c: char) -> bool {
    matches!(c, '.' | ',' | '\'' | '’' | ' ' | '\u{a0}' | '\u{202f}')
}

pub fn figure(text: &str) -> Option<Figure> {
    let chars: Vec<char> = text.chars().collect();
    let start = chars.iter().position(char::is_ascii_digit)?;
    let mut end = start;
    while end < chars.len() {
        let digit = chars.get(end).is_some_and(char::is_ascii_digit);
        let mark = chars.get(end).copied().is_some_and(is_mark);
        let spaced = chars.get(end).is_some_and(|c| c.is_whitespace());
        let digits_after = chars.iter().skip(end + 1).take_while(|c| c.is_ascii_digit()).count();
        if digit || (mark && digits_after > 0 && (!spaced || digits_after == 3)) {
            end += 1;
        } else {
            break;
        }
    }
    let body: String = chars.get(start..end)?.iter().collect();
    let marks: Vec<char> = body.chars().filter(|c| !c.is_ascii_digit()).collect();
    let last = marks.last().copied();
    let trailing = last.map_or(0, |mark| body.chars().rev().take_while(|c| *c != mark).count());
    let grouped = trailing == 3 && marks.iter().all(|c| Some(*c) == last);
    let point = last.filter(|c| matches!(c, '.' | ','));
    let readings = if grouped { [None, point] } else { [point, None] };
    readings.into_iter().find_map(|decimal| {
        let group_mark = marks.iter().copied().find(|c| Some(*c) != decimal);
        let plain: String = body.chars().filter_map(|c| if Some(c) == decimal { Some('.') } else { c.is_ascii_digit().then_some(c) }).collect();
        let figure = Figure {
            prefix: chars.iter().take(start).collect(),
            suffix: chars.iter().skip(end).collect(),
            value: plain.parse().ok()?,
            decimals: if decimal.is_some() { trailing } else { 0 },
            decimal_mark: decimal.unwrap_or(if group_mark == Some(',') { '.' } else { ',' }),
            group_mark,
        };
        (written(&figure) == body).then_some(figure)
    })
}

fn written(figure: &Figure) -> String {
    let fixed = format!("{:.*}", figure.decimals, figure.value);
    let (whole, part) = fixed.split_once('.').unwrap_or((&fixed, ""));
    let mut out = String::new();
    for (index, digit) in whole.chars().enumerate() {
        if index > 0 && (whole.len() - index).is_multiple_of(3) {
            out.extend(figure.group_mark);
        }
        out.push(digit);
    }
    if !part.is_empty() {
        out.push(figure.decimal_mark);
        out.push_str(part);
    }
    out
}

pub fn counter_expression(effect: &str, figure: &Figure) -> String {
    let quote = |text: &str| Value::from(text).to_string();
    let group = figure.group_mark.map(String::from).unwrap_or_default();
    format!(
        "var n = Math.abs(effect({})(\"Slider\").value).toFixed({}).split(\".\");\nvar whole = n[0].replace(/\\B(?=(\\d{{3}})+(?!\\d))/g, {});\n{} + whole + (n.length > 1 ? {} + n[1] : \"\") + {}",
        quote(effect),
        figure.decimals,
        quote(&group),
        quote(&figure.prefix),
        quote(&figure.decimal_mark.to_string()),
        quote(&figure.suffix)
    )
}

pub fn count(layer: &mut Layer, effect: &str, figure: &Figure) {
    if let Some(property) = layer.props.prop_mut("text/sourceText") {
        property.expr = Some(Expression { text: counter_expression(effect, figure), enabled: true });
    }
}

#[cfg(test)]
mod tests {
    use super::{Figure, figure};

    fn read(text: &str) -> Option<(f64, usize, char, Option<char>)> {
        figure(text).map(|Figure { value, decimals, decimal_mark, group_mark, .. }| (value, decimals, decimal_mark, group_mark))
    }

    #[test]
    fn numbers_keep_their_german_or_english_format() {
        assert_eq!(read("1.250 €"), Some((1250.0, 0, ',', Some('.'))));
        assert_eq!(read("1,250 users"), Some((1250.0, 0, '.', Some(','))));
        assert_eq!(read("4,5 %"), Some((4.5, 1, ',', None)));
        assert_eq!(read("$3.75"), Some((3.75, 2, '.', None)));
        assert_eq!(read("1.234.567,89"), Some((1_234_567.89, 2, ',', Some('.'))));
        assert_eq!(read("12 000 km"), Some((12000.0, 0, ',', Some(' '))));
        assert_eq!(read("7"), Some((7.0, 0, ',', None)));
        assert_eq!(read("24 7"), Some((24.0, 0, ',', None)));
        assert_eq!(read("Ohne Zahl"), None);
        assert_eq!(read("0.125"), Some((0.125, 3, '.', None)));
        assert_eq!(read("0,500 l"), Some((0.5, 3, ',', None)));
        for odd in ["24.12.2025", "007", "1.23.456", "192.168.0.1"] {
            assert_eq!(read(odd), None, "{odd}");
        }
        let parts = figure("Über 98 % zufrieden").unwrap();
        assert_eq!((parts.prefix.as_str(), parts.suffix.as_str()), ("Über ", " % zufrieden"));
    }
}
