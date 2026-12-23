use super::{CommandSpec, bad, comp_id, has_layers, layers_p, str_p, unlocked};
use crate::{EngineError, Result, Session, cmd};
use l8engine_project::{
    AudioFades, ClipEdge, ClipTransition, ClipTransitions, Comp, FadeCurve, ItemId, ItemKind, Layer, LayerId, LayerSource, MAX_TRANSITION_SECONDS, Project,
    TimelineTrackKind, TransitionDirection, TransitionKind, supports_audio_fades, supports_transitions,
};
use l8engine_time::Tick;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};

const APPLY: &str = "transition.apply";
const EDIT: &str = "transition.edit";
const REMOVE: &str = "transition.remove";
const FADE: &str = "layer.fade";
const LOCKED_PARTNER: &str = "the clip on the other side of the cut is locked";
const EDGES: [ClipEdge; 2] = [ClipEdge::Start, ClipEdge::End];

#[derive(Clone, Copy, PartialEq, Eq)]
enum Medium {
    Picture,
    Sound,
}

#[derive(Clone, Copy)]
struct Look {
    kind: TransitionKind,
    direction: TransitionDirection,
    curve: FadeCurve,
}

#[derive(Clone, Copy)]
enum Align {
    Auto,
    Center,
    Before,
    After,
}

#[derive(Clone, Copy, PartialEq)]
struct Target {
    layer: LayerId,
    edge: ClipEdge,
    medium: Medium,
}

fn choice<T: DeserializeOwned>(cmd: &str, p: &Value, key: &str, options: &str) -> Result<Option<T>> {
    match p.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => serde_json::from_value(v.clone()).map(Some).map_err(|_| bad(cmd, format!("unknown {key} {v}; use one of {options}"))),
    }
}

fn kind_p(cmd: &str, p: &Value) -> Result<Option<TransitionKind>> {
    choice(cmd, p, "kind", "dissolve, dipBlack, dipWhite, wipe, push, slide, zoom, blur")
}

fn direction_p(cmd: &str, p: &Value) -> Result<Option<TransitionDirection>> {
    choice(cmd, p, "direction", "right, left, up, down")
}

fn curve_p(cmd: &str, p: &Value, key: &str) -> Result<Option<FadeCurve>> {
    choice(cmd, p, key, "linear, smooth, exponential")
}

fn seconds_p(cmd: &str, p: &Value, key: &str) -> Result<Option<f64>> {
    match p.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => {
            v.as_f64().filter(|s| (0.0..=MAX_TRANSITION_SECONDS as f64).contains(s)).map(Some).ok_or_else(|| bad(cmd, format!("{key} must be 0 to 60 seconds")))
        }
    }
}

fn media_p(cmd: &str, p: &Value, default: &str) -> Result<Vec<Medium>> {
    match str_p(p, "media").unwrap_or(default) {
        "video" => Ok(vec![Medium::Picture]),
        "audio" => Ok(vec![Medium::Sound]),
        "both" => Ok(vec![Medium::Picture, Medium::Sound]),
        other => Err(bad(cmd, format!("unknown media `{other}`; use video, audio or both"))),
    }
}

fn align_p(cmd: &str, p: &Value) -> Result<Option<Align>> {
    match str_p(p, "align") {
        None => Ok(None),
        Some("auto") => Ok(Some(Align::Auto)),
        Some("center") => Ok(Some(Align::Center)),
        Some("before") => Ok(Some(Align::Before)),
        Some("after") => Ok(Some(Align::After)),
        Some(other) => Err(bad(cmd, format!("unknown align `{other}`; use auto, center, before or after"))),
    }
}

fn edge_name(edge: ClipEdge) -> &'static str {
    if edge == ClipEdge::Start { "start" } else { "end" }
}

fn opposite(edge: ClipEdge) -> ClipEdge {
    if edge == ClipEdge::Start { ClipEdge::End } else { ClipEdge::Start }
}

fn has_picture(project: &Project, layer: &Layer) -> bool {
    supports_transitions(layer)
        && match layer.source {
            LayerSource::Footage { item } => matches!(project.item(item).map(|i| &i.kind), Some(ItemKind::Footage(f)) if f.has_video),
            _ => true,
        }
}

fn takes(project: &Project, layer: &Layer, medium: Medium) -> bool {
    match medium {
        Medium::Picture => has_picture(project, layer),
        Medium::Sound => supports_audio_fades(project, layer),
    }
}

fn touching<'a>(project: &Project, comp: &'a Comp, layer: &Layer, edge: ClipEdge, medium: Medium) -> Option<&'a Layer> {
    let cut = if edge == ClipEdge::End { layer.out_point } else { layer.in_point };
    let tolerance = Tick(comp.frame_duration().0 / 2);
    let own = comp.layers.iter().position(|l| l.id == layer.id)?;
    let overlay = |l: &Layer| matches!(l.source, LayerSource::Text | LayerSource::Shape);
    comp.layers
        .iter()
        .enumerate()
        .filter(|(_, l)| l.id != layer.id && !l.switches.locked && comp.can_join(layer.id, l.id) && takes(project, l, medium))
        .filter(|(_, l)| medium == Medium::Sound || l.switches.video)
        .filter(|(_, l)| !partner(comp, Target { layer: l.id, edge: opposite(edge), medium }).is_some_and(|p| p.switches.locked))
        .filter(|(_, l)| (if edge == ClipEdge::End { l.in_point } else { l.out_point } - cut).abs() < tolerance)
        .min_by_key(|(i, l)| (overlay(l) != overlay(layer), i.abs_diff(own)))
        .map(|(_, l)| l)
}

fn partner<'a>(comp: &'a Comp, target: Target) -> Option<&'a Layer> {
    let layer = comp.layer(target.layer)?;
    match target.medium {
        Medium::Picture => comp.transition_partner(layer, target.edge),
        Medium::Sound => comp.audio_partner(layer, target.edge),
    }
}

fn milliseconds(t: Tick) -> u32 {
    (t.seconds() * 1000.0).round().clamp(0.0, 60_000.0) as u32
}

fn write(layer: &mut Layer, edge: ClipEdge, medium: Medium, look: Look, duration: Tick, joined: bool) {
    match medium {
        Medium::Picture => {
            let direction = if look.kind.directional() { look.direction } else { TransitionDirection::Right };
            layer.transitions.set(edge, Some(ClipTransition { kind: look.kind, direction, duration, curve: look.curve, joined }));
        }
        Medium::Sound => set_sound(&mut layer.audio_fades, edge, duration, look.curve, joined),
    }
}

fn set_sound(fades: &mut AudioFades, edge: ClipEdge, duration: Tick, curve: FadeCurve, joined: bool) {
    match edge {
        ClipEdge::Start => (fades.fade_in_ms, fades.curve_in, fades.join_in) = (milliseconds(duration), curve, joined),
        ClipEdge::End => (fades.fade_out_ms, fades.curve_out, fades.join_out) = (milliseconds(duration), curve, joined),
    }
}

fn clear(layer: &mut Layer, edge: ClipEdge, medium: Medium) {
    match medium {
        Medium::Picture => layer.transitions.set(edge, None),
        Medium::Sound => layer.audio_fades.clear(edge),
    }
}

fn occupied(layer: &Layer, edge: ClipEdge, medium: Medium) -> bool {
    match medium {
        Medium::Picture => layer.transitions.at(edge).is_some(),
        Medium::Sound => sound_length(&layer.audio_fades, edge) > Tick::ZERO || layer.audio_fades.joined(edge),
    }
}

fn sound_length(fades: &AudioFades, edge: ClipEdge) -> Tick {
    Tick::from_units(i64::from(if edge == ClipEdge::Start { fades.fade_in_ms } else { fades.fade_out_ms }), 1000)
}

fn length(layer: &Layer, edge: ClipEdge, medium: Medium) -> Tick {
    match medium {
        Medium::Picture => layer.transitions.at(edge).map_or(Tick::ZERO, |t| t.duration),
        Medium::Sound => sound_length(&layer.audio_fades, edge),
    }
}

fn look_of(layer: &Layer, edge: ClipEdge, medium: Medium) -> Option<Look> {
    match medium {
        Medium::Picture => layer.transitions.at(edge).map(|t| Look { kind: t.kind, direction: t.direction, curve: t.curve }),
        Medium::Sound => occupied(layer, edge, medium).then(|| Look {
            kind: TransitionKind::Dissolve,
            direction: TransitionDirection::Right,
            curve: layer.audio_fades.curve(edge),
        }),
    }
}

fn split_length(project: &Project, comp: &Comp, out: &Layer, into: &Layer, frames: i64, align: Align) -> [Tick; 2] {
    let rate = comp.frame_rate;
    let shares = |before: i64| [rate.tick_of(before), rate.tick_of(frames - before)];
    let centered = frames / 2;
    match align {
        Align::Center => shares(centered),
        Align::Before => shares(frames),
        Align::After => shares(0),
        Align::Auto => {
            let cut = into.in_point;
            let tail = project.material_span(comp, out).1 - cut;
            let head = cut - project.material_span(comp, into).0;
            let [before, after] = shares(centered);
            let whole = rate.tick_of(frames);
            match (head >= before, tail >= after) {
                (true, false) if head >= whole => shares(frames),
                (false, true) if tail >= whole => shares(0),
                _ => shares(centered),
            }
        }
    }
}

fn frames_of(comp: &Comp, seconds: f64) -> i64 {
    (seconds * comp.frame_rate.as_f64()).round().max(1.0) as i64
}

struct Standard {
    look: Look,
    seconds: f64,
}

fn standard(s: &Session) -> Standard {
    let g = &s.prefs.general;
    let named = |v: &str| Value::String(v.to_string());
    Standard {
        look: Look {
            kind: serde_json::from_value(named(&g.default_transition)).unwrap_or(TransitionKind::Dissolve),
            direction: serde_json::from_value(named(&g.default_transition_direction)).unwrap_or_default(),
            curve: serde_json::from_value(named(&g.default_transition_curve)).unwrap_or_default(),
        },
        seconds: g.default_transition_seconds.clamp(0.0, MAX_TRANSITION_SECONDS as f64),
    }
}

fn targets(s: &Session, cmd: &str, p: &Value, media: &[Medium], both_edges: bool) -> Result<(ItemId, Vec<Target>)> {
    let cid = comp_id(s, p)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let mut spots: Vec<(LayerId, ClipEdge)> = vec![];
    if let Some(Value::Array(edges)) = p.get("edges") {
        for e in edges {
            let layer = e.get("layer").and_then(|v| super::resolve_layer(comp, v)).ok_or_else(|| bad(cmd, format!("no layer in edge {e}")))?;
            let edge = choice(cmd, e, "edge", "start, end")?.ok_or_else(|| bad(cmd, "each edge needs `edge`: start or end"))?;
            spots.push((layer, edge));
        }
        let ids = unlocked(s, cid, spots.iter().map(|(id, _)| *id).collect(), cmd)?;
        spots.retain(|(id, _)| ids.contains(id));
    } else {
        let ids = unlocked(s, cid, layers_p(s, p)?.1, cmd)?;
        let edges: &[ClipEdge] = match str_p(p, "edge") {
            Some("start") => &[ClipEdge::Start],
            Some("end") => &[ClipEdge::End],
            Some("both") => &EDGES,
            None if both_edges => &EDGES,
            Some("cuts") => {
                for id in &ids {
                    let Some(l) = comp.layer(*id) else { continue };
                    let meets = |edge| {
                        media
                            .iter()
                            .any(|m| takes(&s.project, l, *m) && touching(&s.project, comp, l, edge, *m).is_some_and(|n| ids.len() < 2 || ids.contains(&n.id)))
                    };
                    spots.extend(EDGES.into_iter().filter(|edge| meets(*edge)).map(|edge| (*id, edge)));
                }
                if spots.is_empty() {
                    return Err(bad(cmd, "no two of these clips meet at a cut"));
                }
                &[]
            }
            Some(other) => return Err(bad(cmd, format!("unknown edge `{other}`; use start, end, both or cuts"))),
            None => return Err(bad(cmd, "`edge` required: start, end, both or cuts")),
        };
        spots.extend(ids.iter().flat_map(|id| edges.iter().map(|edge| (*id, *edge))));
    }
    let found: Vec<Target> = spots
        .into_iter()
        .flat_map(|(layer, edge)| media.iter().map(move |medium| Target { layer, edge, medium: *medium }))
        .filter(|t| comp.layer(t.layer).is_some_and(|l| takes(&s.project, l, t.medium)))
        .collect();
    if found.is_empty() {
        return Err(bad(cmd, "none of these layers has a picture or sound to blend"));
    }
    Ok((cid, found))
}

fn without_locked_partner(s: &Session, cid: ItemId, cmd: &str, found: Vec<Target>) -> Result<Vec<Target>> {
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let free: Vec<Target> = found.into_iter().filter(|t| !partner(comp, *t).is_some_and(|l| l.switches.locked)).collect();
    if free.is_empty() { Err(bad(cmd, LOCKED_PARTNER)) } else { Ok(free) }
}

fn detach(comp: &mut Comp, target: Target) {
    let other = partner(comp, target).map(|l| l.id);
    if let Some(l) = other.and_then(|id| comp.layer_mut(id)) {
        clear(l, opposite(target.edge), target.medium);
    }
}

fn fit_into_comp(comp: &mut Comp, target: Target) {
    let end = comp.duration;
    let Some(l) = comp.layer(target.layer) else { return };
    let trimmed = match target.edge {
        ClipEdge::Start if l.in_point < Tick::ZERO && l.out_point > Tick::ZERO => (Tick::ZERO, l.out_point),
        ClipEdge::End if l.out_point > end && l.in_point < end => (l.in_point, end),
        _ => return,
    };
    if let Some(l) = comp.layer_mut(target.layer) {
        (l.in_point, l.out_point) = trimmed;
    }
}

struct Placement {
    look: Look,
    sound: FadeCurve,
    seconds: f64,
    align: Align,
    join: bool,
}

fn place(project: &mut Project, cid: ItemId, found: &[Target], plan: &Placement) -> Result<Vec<Target>> {
    let mut done: Vec<Target> = vec![];
    for target in found {
        if done.contains(target) {
            continue;
        }
        fit_into_comp(project.comp_mut(cid).ok_or(EngineError::NoComp)?, *target);
        let comp = project.comp(cid).ok_or(EngineError::NoComp)?;
        let layer = comp.layer(target.layer).ok_or(EngineError::NoComp)?;
        let look = if target.medium == Medium::Sound { Look { curve: plan.sound, ..plan.look } } else { plan.look };
        let frames = frames_of(comp, plan.seconds);
        let neighbour = plan.join.then(|| touching(project, comp, layer, target.edge, target.medium)).flatten();
        let pair = neighbour.map(|n| {
            let (out, into) = if target.edge == ClipEdge::End { (layer, n) } else { (n, layer) };
            (out.id, into.id, split_length(project, comp, out, into, frames, plan.align))
        });
        let length = comp.frame_rate.tick_of(frames);
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        match pair {
            Some((out, into, [before, after])) => {
                for (layer, edge, share) in [(out, ClipEdge::End, before), (into, ClipEdge::Start, after)] {
                    let side = Target { layer, edge, medium: target.medium };
                    detach(comp, side);
                    if let Some(l) = comp.layer_mut(layer) {
                        write(l, edge, target.medium, look, share, true);
                    }
                    done.push(side);
                }
            }
            None => {
                detach(comp, *target);
                if let Some(l) = comp.layer_mut(target.layer) {
                    write(l, target.edge, target.medium, look, length, false);
                }
                done.push(*target);
            }
        }
    }
    Ok(done)
}

fn report(s: &Session, cid: ItemId, done: &[Target]) -> Value {
    let Some(comp) = s.project.comp(cid) else { return Value::Null };
    let rows: Vec<Value> = done
        .iter()
        .filter_map(|t| {
            let layer = comp.layer(t.layer)?;
            let mut row = edge_json(&s.project, comp, layer, t.edge, t.medium)?;
            row["layer"] = json!(t.layer.0);
            row["edge"] = json!(edge_name(t.edge));
            row["media"] = json!(if t.medium == Medium::Picture { "video" } else { "audio" });
            Some(row)
        })
        .collect();
    json!({"transitions": rows})
}

fn apply_with(s: &mut Session, cmd: &str, p: &Value, media: &str, both_edges: bool) -> Result<Value> {
    let chosen = str_p(p, "media").is_some();
    let mut media = media_p(cmd, p, media)?;
    let std = standard(s);
    let kind = kind_p(cmd, p)?;
    let curve = curve_p(cmd, p, "curve")?;
    let look = Look {
        kind: kind.unwrap_or(std.look.kind),
        direction: direction_p(cmd, p)?.unwrap_or(if kind.is_none() { std.look.direction } else { TransitionDirection::Right }),
        curve: curve.unwrap_or(std.look.curve),
    };
    let plan = Placement {
        look,
        sound: curve.unwrap_or(FadeCurve::Smooth),
        seconds: seconds_p(cmd, p, "duration")?.unwrap_or(std.seconds),
        align: align_p(cmd, p)?.unwrap_or(Align::Auto),
        join: super::b_p(p, "join").unwrap_or(true),
    };
    if plan.seconds <= 0.0 {
        return Err(bad(cmd, "duration must be longer than 0 seconds"));
    }
    let (cid, found) = match targets(s, cmd, p, &media, both_edges) {
        Err(_) if !chosen && media == [Medium::Picture] => {
            media = vec![Medium::Sound];
            targets(s, cmd, p, &media, both_edges)?
        }
        other => other?,
    };
    let found = without_locked_partner(s, cid, cmd, found)?;
    let done = s.edit("Apply Transition", None, |project, _| place(project, cid, &found, &plan))?;
    Ok(report(s, cid, &done))
}

fn apply(s: &mut Session, p: &Value) -> Result<Value> {
    apply_with(s, APPLY, p, "video", false)
}

fn apply_default(s: &mut Session, p: &Value) -> Result<Value> {
    apply_with(s, "transition.applyDefault", p, "both", true)
}

fn single_target(s: &Session, cmd: &str, p: &Value) -> Result<(ItemId, Target)> {
    let (cid, layer) = super::layer_p(s, p, cmd)?;
    let edge = choice(cmd, p, "edge", "start, end")?.ok_or_else(|| bad(cmd, "`edge` required: start or end"))?;
    unlocked(s, cid, vec![layer], cmd)?;
    let medium = match str_p(p, "media") {
        Some("audio") => Medium::Sound,
        None | Some("video") => Medium::Picture,
        Some(other) => return Err(bad(cmd, format!("unknown media `{other}`; use video or audio"))),
    };
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let l = comp.layer(layer).ok_or(EngineError::NoComp)?;
    if !occupied(l, edge, medium) {
        return Err(bad(cmd, format!("“{}” has no transition at its {}", l.name, edge_name(edge))));
    }
    Ok((cid, Target { layer, edge, medium }))
}

fn edit(s: &mut Session, p: &Value) -> Result<Value> {
    let (cid, target) = single_target(s, EDIT, p)?;
    let (kind, direction, curve) = (kind_p(EDIT, p)?, direction_p(EDIT, p)?, curve_p(EDIT, p, "curve")?);
    let (duration, before, after) = (seconds_p(EDIT, p, "duration")?, seconds_p(EDIT, p, "before")?, seconds_p(EDIT, p, "after")?);
    let align = align_p(EDIT, p)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let layer = comp.layer(target.layer).ok_or(EngineError::NoComp)?;
    let other = partner(comp, target);
    if other.is_some_and(|l| l.switches.locked) {
        return Err(bad(EDIT, LOCKED_PARTNER));
    }
    let old = look_of(layer, target.edge, target.medium).ok_or_else(|| bad(EDIT, "no transition"))?;
    let look = Look { kind: kind.unwrap_or(old.kind), direction: direction.unwrap_or(old.direction), curve: curve.unwrap_or(old.curve) };
    let rate = comp.frame_rate;
    let snapped = |seconds: f64| rate.snap_nearest(Tick::from_seconds_f64(seconds));
    let sides = match other {
        None => {
            let length = duration.map_or(length(layer, target.edge, target.medium), |d| rate.tick_of(frames_of(comp, d)));
            vec![(target, length)]
        }
        Some(other) => {
            let (out, into) = if target.edge == ClipEdge::End { (layer, other) } else { (other, layer) };
            let mut shares = [length(out, ClipEdge::End, target.medium), length(into, ClipEdge::Start, target.medium)];
            if duration.is_some() || align.is_some() {
                let total = duration.map_or_else(|| frames_of(comp, (shares[0] + shares[1]).seconds()), |d| frames_of(comp, d));
                shares = match align {
                    Some(align) => split_length(&s.project, comp, out, into, total, align),
                    None => {
                        let whole = (shares[0] + shares[1]).seconds().max(1e-9);
                        let first = ((shares[0].seconds() / whole) * total as f64).round() as i64;
                        [rate.tick_of(first), rate.tick_of(total - first)]
                    }
                };
            }
            shares = [before.map_or(shares[0], snapped), after.map_or(shares[1], snapped)];
            if (shares[0] + shares[1]).seconds() * rate.as_f64() < 0.5 {
                return Err(bad(EDIT, "a transition needs at least one frame"));
            }
            vec![
                (Target { layer: out.id, edge: ClipEdge::End, medium: target.medium }, shares[0]),
                (Target { layer: into.id, edge: ClipEdge::Start, medium: target.medium }, shares[1]),
            ]
        }
    };
    let joined = other.is_some();
    s.edit("Edit Transition", super::merge_p(p), |project, _| {
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        for (side, length) in &sides {
            if let Some(l) = comp.layer_mut(side.layer) {
                write(l, side.edge, side.medium, look, *length, joined);
            }
        }
        Ok(())
    })?;
    let done: Vec<Target> = sides.iter().map(|(t, _)| *t).collect();
    Ok(report(s, cid, &done))
}

fn remove(s: &mut Session, p: &Value) -> Result<Value> {
    let media = media_p(REMOVE, p, "both")?;
    let (cid, found) = targets(s, REMOVE, p, &media, true)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let found: Vec<Target> = found.into_iter().filter(|t| comp.layer(t.layer).is_some_and(|l| occupied(l, t.edge, t.medium))).collect();
    if found.is_empty() {
        return Ok(json!({"removed": 0}));
    }
    let found = without_locked_partner(s, cid, REMOVE, found)?;
    s.edit("Remove Transition", None, |project, _| {
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        for target in &found {
            detach(comp, *target);
            if let Some(l) = comp.layer_mut(target.layer) {
                clear(l, target.edge, target.medium);
            }
        }
        Ok(())
    })?;
    Ok(json!({"removed": found.len()}))
}

fn fade(s: &mut Session, p: &Value) -> Result<Value> {
    let media = media_p(FADE, p, "both")?;
    let lengths = [seconds_p(FADE, p, "in")?, seconds_p(FADE, p, "out")?];
    let shared = curve_p(FADE, p, "curve")?;
    let curves = [curve_p(FADE, p, "curveIn")?.or(shared), curve_p(FADE, p, "curveOut")?.or(shared)];
    if lengths == [None, None] && curves == [None, None] {
        return Err(bad(FADE, "give `in` and/or `out` in seconds (0 removes the fade)"));
    }
    let (cid, found) = targets(s, FADE, p, &media, true)?;
    let asked = |t: &Target| lengths[usize::from(t.edge == ClipEdge::End)].is_some() || curves[usize::from(t.edge == ClipEdge::End)].is_some();
    let found = without_locked_partner(s, cid, FADE, found.into_iter().filter(asked).collect())?;
    let done = s.edit("Fade Layer", super::merge_p(p), |project, _| {
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        let rate = comp.frame_rate;
        let mut done = vec![];
        for target in &found {
            let side = usize::from(target.edge == ClipEdge::End);
            let Some(layer) = comp.layer(target.layer) else { continue };
            let old = look_of(layer, target.edge, target.medium);
            let length = match lengths[side] {
                Some(seconds) if seconds <= 0.0 => Tick::ZERO,
                Some(seconds) => rate.tick_of(frames_of(comp, seconds)),
                None if old.is_some() && curves[side].is_some() => length(layer, target.edge, target.medium),
                None => continue,
            };
            let plain = Look { kind: TransitionKind::Dissolve, direction: TransitionDirection::Right, curve: FadeCurve::Linear };
            let look = old.unwrap_or(plain);
            let look = Look { curve: curves[side].unwrap_or(look.curve), ..look };
            detach(comp, *target);
            if length > Tick::ZERO {
                fit_into_comp(comp, *target);
            }
            let Some(layer) = comp.layer_mut(target.layer) else { continue };
            if length > Tick::ZERO {
                write(layer, target.edge, target.medium, look, length, false);
                done.push(*target);
            } else {
                clear(layer, target.edge, target.medium);
            }
        }
        Ok(done)
    })?;
    Ok(report(s, cid, &done))
}

fn edge_json(project: &Project, comp: &Comp, layer: &Layer, edge: ClipEdge, medium: Medium) -> Option<Value> {
    let look = look_of(layer, edge, medium)?;
    let span = layer.out_point - layer.in_point;
    let (ramps, window, other) = match medium {
        Medium::Picture => (layer.transitions.effective(span), comp.transition_window(layer, edge), comp.transition_partner(layer, edge)),
        Medium::Sound => (layer.audio_fades.effective(span), comp.audio_window(layer, edge), comp.audio_partner(layer, edge)),
    };
    let mut o = json!({
        "curve": look.curve,
        "duration": length(layer, edge, medium).seconds(),
        "effective": ramps[usize::from(edge == ClipEdge::End)].seconds(),
        "partner": other.map(|l| l.id.0),
    });
    if medium == Medium::Picture {
        o["kind"] = json!(look.kind);
        if look.kind.directional() {
            o["direction"] = json!(look.direction);
        }
    }
    if let (Some(window), Some(other)) = (window, other) {
        let (out, into) = if edge == ClipEdge::End { (layer, other) } else { (other, layer) };
        let room = |l: &Layer, taken: ClipEdge| (l.out_point - l.in_point - length(l, taken, medium)).seconds().clamp(0.0, MAX_TRANSITION_SECONDS as f64);
        o["partnerLocked"] = json!(other.switches.locked);
        o["limits"] = json!([room(out, ClipEdge::Start), room(into, ClipEdge::End)]);
        o["window"] = json!([window.start.seconds(), window.end.seconds()]);
        o["repeatsFrames"] = json!(project.missing_material(comp, layer, edge, window) || project.missing_material(comp, other, opposite(edge), window));
    }
    Some(o)
}

pub(crate) fn layer_json(project: &Project, comp: &Comp, layer: &Layer, sound: bool) -> Value {
    let medium = if sound { Medium::Sound } else { Medium::Picture };
    let edges: Map<String, Value> =
        EDGES.into_iter().filter_map(|edge| Some((edge_name(edge).to_string(), edge_json(project, comp, layer, edge, medium)?))).collect();
    if edges.is_empty() { Value::Null } else { Value::Object(edges) }
}

fn touches(a: &Layer, edge: ClipEdge, b: &Layer, tolerance: Tick) -> bool {
    (if edge == ClipEdge::End { b.in_point - a.out_point } else { b.out_point - a.in_point }).abs() < tolerance
}

pub(crate) fn drop_lone_joins(comp: &mut Comp, copies: &[LayerId]) {
    let mut lone = vec![];
    let tolerance = Tick(comp.frame_duration().0 / 2);
    let chosen: std::collections::HashSet<LayerId> = copies.iter().copied().collect();
    let copied: Vec<&Layer> = comp.layers.iter().filter(|l| chosen.contains(&l.id)).collect();
    for l in &copied {
        for edge in EDGES {
            for medium in [Medium::Picture, Medium::Sound] {
                let joined = |l: &Layer, edge| match medium {
                    Medium::Picture => l.transitions.at(edge).is_some_and(|t| t.joined),
                    Medium::Sound => l.audio_fades.joined(edge),
                };
                let company = || copied.iter().filter(|o| o.id != l.id).any(|o| touches(l, edge, o, tolerance) && joined(o, opposite(edge)));
                if joined(l, edge) && !company() {
                    lone.push(Target { layer: l.id, edge, medium });
                }
            }
        }
    }
    for t in lone {
        if let Some(l) = comp.layer_mut(t.layer) {
            clear(l, t.edge, t.medium);
        }
    }
}

fn at_border(l: &Layer, edge: ClipEdge, span: (Tick, Tick)) -> bool {
    if edge == ClipEdge::Start { l.in_point == span.0 } else { l.out_point == span.1 }
}

pub(crate) struct OuterJoins {
    reach: Vec<(LayerId, ClipEdge, Tick)>,
    pub(crate) holds_frames: bool,
}

impl OuterJoins {
    pub(crate) fn of(project: &Project, comp: &Comp, ids: &[LayerId], span: (Tick, Tick)) -> OuterJoins {
        let mut found = OuterJoins { reach: vec![], holds_frames: false };
        for l in comp.layers.iter().filter(|l| ids.contains(&l.id)) {
            for edge in EDGES.into_iter().filter(|edge| at_border(l, *edge, span)) {
                for medium in [Medium::Picture, Medium::Sound] {
                    let outside = partner(comp, Target { layer: l.id, edge, medium }).is_some_and(|o| !ids.contains(&o.id));
                    let window = if medium == Medium::Picture { comp.transition_window(l, edge) } else { comp.audio_window(l, edge) };
                    let Some(window) = window.filter(|_| outside) else { continue };
                    found.holds_frames |= medium == Medium::Picture && project.missing_material(comp, l, edge, window);
                    found.reach.push((l.id, edge, if edge == ClipEdge::Start { window.start } else { window.end }));
                }
            }
        }
        found
    }

    pub(crate) fn take_track_place(&self, comp: &mut Comp, old: &[LayerId], new: LayerId, span: (Tick, Tick)) {
        let holder = |id: &LayerId| self.reach.iter().any(|(layer, ..)| layer == id);
        let Some(at) = comp.timeline_tracks.iter().position(|t| t.kind == TimelineTrackKind::Video && t.layers.iter().any(holder)) else { return };
        let half = Tick(comp.frame_duration().0 / 2);
        let crowded = comp.timeline_tracks[at]
            .layers
            .iter()
            .filter(|id| !old.contains(id))
            .filter_map(|id| comp.layer(*id))
            .any(|l| l.in_point + half < span.1 && l.out_point > span.0 + half);
        if crowded {
            return;
        }
        let layers = &mut comp.timeline_tracks[at].layers;
        let slot = layers.iter().position(holder).unwrap_or(0);
        layers[slot] = new;
        layers.retain(|id| !old.contains(id));
    }

    pub(crate) fn extend(&self, inner: &mut Comp) {
        let end = inner.duration;
        for (id, edge, bound) in &self.reach {
            let Some(l) = inner.layer_mut(*id) else { continue };
            match edge {
                ClipEdge::Start => l.in_point = l.in_point.min((*bound).max(Tick::ZERO)),
                ClipEdge::End => l.out_point = l.out_point.max((*bound).min(end)),
            }
        }
    }
}

pub(crate) fn swap_track_layer(comp: &mut Comp, old: LayerId, new: LayerId) {
    for id in comp.timeline_tracks.iter_mut().flat_map(|t| &mut t.layers).filter(|id| **id == old) {
        *id = new;
    }
}

pub(crate) fn take_outer_joins(inner: &mut Comp, span: (Tick, Tick)) -> (ClipTransitions, AudioFades) {
    let ids: Vec<LayerId> = inner.layers.iter().map(|l| l.id).collect();
    let (mut transitions, mut fades) = (ClipTransitions::default(), AudioFades::default());
    for l in inner.layers.iter() {
        for edge in EDGES {
            if !at_border(l, edge, span) {
                continue;
            }
            if let Some(t) = l.transitions.at(edge).filter(|t| t.joined && inner.transition_partner(l, edge).is_none()) {
                transitions.set(edge, Some(t));
            }
            if l.audio_fades.joined(edge) && inner.audio_partner(l, edge).is_none() {
                set_sound(&mut fades, edge, sound_length(&l.audio_fades, edge), l.audio_fades.curve(edge), true);
            }
        }
    }
    drop_lone_joins(inner, &ids);
    (transitions, fades)
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        cmd!(
            "transition.apply",
            "Apply Transition",
            [],
            None,
            "{layers?, edge?: start|end|both|cuts, edges?: [{layer, edge}], kind?: dissolve|dipBlack|dipWhite|wipe|push|slide|zoom|blur, direction?: right|left|up|down, duration? (s), curve?: linear|smooth|exponential, align?: auto|center|before|after, media?: video|audio|both, join?: bool}",
            super::has_comp,
            apply
        ),
        cmd!(
            "transition.applyDefault",
            "Apply Default Transition",
            ["Animation"],
            Some("Shift+D"),
            "{layers?, edge?: start|end|both|cuts}",
            has_layers,
            apply_default
        ),
        cmd!(
            "transition.edit",
            "Edit Transition",
            [],
            None,
            "{layer?, edge: start|end, media?: video|audio, kind?, direction?, curve?, duration? (s), align?: auto|center|before|after, before? (s before the cut), after? (s after the cut)}",
            super::has_comp,
            edit
        ),
        cmd!(
            "transition.remove",
            "Remove Transitions",
            ["Animation"],
            None,
            "{layers?, edge?: start|end|both|cuts, edges?: [{layer, edge}], media?: video|audio|both}",
            super::has_comp,
            remove
        ),
        cmd!(
            "layer.fade",
            "Fade Layer In and Out",
            [],
            None,
            "{layers?, in? (s, 0 removes), out? (s, 0 removes), curve?: linear|smooth|exponential, curveIn?, curveOut?, media?: both|video|audio}",
            super::has_comp,
            fade
        ),
    ]
}

#[cfg(test)]
mod tests;
