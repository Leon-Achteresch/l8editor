use l8engine_project::{ItemId, Layer, LayerId, PropGroup, Property, limits};
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::super::{bad, layers_p, unlocked};
use crate::{EngineError, Result, Session};

const CMD: &str = "clip.pasteAttributes";
const ALL: [&str; 7] = ["transform", "opacity", "blend", "effects", "masks", "styles", "audio"];

pub(super) fn can_paste(s: &Session) -> std::result::Result<(), String> {
    super::super::has_layers(s)?;
    if s.state.clipboard.is_empty() { Err("copy a clip first".into()) } else { Ok(()) }
}

fn wanted(p: &Value) -> Result<Vec<String>> {
    let Some(list) = p.get("attributes").and_then(Value::as_array) else { return Ok(ALL.iter().map(|name| (*name).to_string()).collect()) };
    let names: Vec<String> = list.iter().filter_map(Value::as_str).map(str::to_string).collect();
    match names.iter().find(|name| !ALL.contains(&name.as_str())) {
        Some(name) => Err(bad(CMD, format!("unknown attribute `{name}`"))),
        None if names.is_empty() => Err(bad(CMD, "choose at least one attribute")),
        None => Ok(names),
    }
}

fn retime(property: &mut Property, by: Tick) {
    for key in &mut property.keys {
        key.time += by;
    }
}

fn copy_values(from: Option<&PropGroup>, to: Option<&mut PropGroup>, by: Tick, accepts: impl Fn(&str) -> bool) -> usize {
    let (Some(from), Some(to)) = (from, to) else { return 0 };
    let mut copied = 0;
    for source in from.props().filter(|property| accepts(&property.match_id)) {
        let Some(target) = to.get_mut(&source.match_id) else { continue };
        if std::mem::discriminant(&target.value) != std::mem::discriminant(&source.value) {
            continue;
        }
        target.value = source.value.clone();
        target.keys = source.keys.clone();
        target.expr = source.expr.clone();
        retime(target, by);
        copied += 1;
    }
    copied
}

fn append_groups(from: Option<&PropGroup>, to: Option<&mut PropGroup>, by: Tick, next: &mut u64) -> usize {
    let (Some(from), Some(to)) = (from, to) else { return 0 };
    let mut copied = 0;
    for child in &from.children {
        let mut child = child.clone();
        if let Some(group) = child.as_group_mut() {
            group.walk_mut(&mut |property| retime(property, by));
            group.reassign_uids(next);
            copied += 1;
            to.children.push(child);
        }
    }
    copied
}

fn apply(source: &Layer, target: &mut Layer, names: &[String], next: &mut u64) -> usize {
    let has = |name: &str| names.iter().any(|wanted| wanted == name);
    let by = target.layer_time(target.in_point) - source.layer_time(source.in_point);
    let mut copied = 0;
    if has("transform") && source.is_3d() == target.is_3d() {
        copied += copy_values(source.transform(), target.transform_mut(), by, |name| name != "opacity");
    }
    if has("opacity") {
        copied += copy_values(source.transform(), target.transform_mut(), by, |name| name == "opacity");
    }
    if has("blend") {
        target.blend_mode = source.blend_mode;
        copied += 1;
    }
    if has("effects") {
        copied += append_groups(source.effects(), target.props.sub_mut("effects"), by, next);
    }
    if has("masks") {
        copied += append_groups(source.masks(), target.props.sub_mut("masks"), by, next);
    }
    if has("styles")
        && let Some(styles) = source.layer_styles()
    {
        let mut styles = styles.clone();
        styles.walk_mut(&mut |property| retime(property, by));
        styles.reassign_uids(next);
        target.props.children.retain(|child| child.as_group().is_none_or(|group| group.match_id != styles.match_id));
        target.props.children.push(l8engine_project::Node::Group(styles));
        copied += 1;
    }
    if has("audio") {
        copied += copy_values(source.props.sub("audio"), target.props.sub_mut("audio"), by, |_| true);
    }
    copied
}

pub(super) fn paste(s: &mut Session, p: &Value) -> Result<Value> {
    let names = wanted(p)?;
    let (cid, ids): (ItemId, Vec<LayerId>) = layers_p(s, p)?;
    let ids = unlocked(s, cid, ids, CMD)?;
    let source = s.state.clipboard.first().cloned().ok_or_else(|| bad(CMD, "copy a clip first"))?;
    let copied = s.edit("Paste Attributes", None, |project, _| {
        let first = project.next_id;
        let mut next = first;
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        let mut copied = 0;
        for layer in comp.layers.iter_mut_where(|layer| ids.contains(&layer.id)) {
            copied += apply(&source, layer, &names, &mut next);
            if next - first > limits::MAX_OBJECTS as u64 {
                return Err(bad(CMD, "too many effects and masks for one paste; choose fewer clips"));
            }
        }
        project.next_id = next + 1;
        if copied == 0 { Err(bad(CMD, "the copied clip has none of these attributes")) } else { Ok(copied) }
    })?;
    Ok(json!({"from": source.name, "layers": ids.len(), "attributes": copied}))
}
