//! Read-only queries for agents (not journaled).

use std::collections::HashMap;

use l8engine_project::{GroupKind, ItemKind, Layer, LayerId, LayerSource, Node, PropGroup};
use serde_json::{Value, json};

use super::{CommandSpec, b_p, comp_id, layer_p, str_p};
use crate::{EngineError, Result, Session, query};

fn list(s: &mut Session, p: &Value) -> Result<Value> {
    let filter = str_p(p, "filter").map(str::to_ascii_lowercase);
    let only = b_p(p, "enabledOnly").unwrap_or(false);
    let schemas = b_p(p, "schemas").unwrap_or(false);
    let v: Vec<Value> = super::command_specs()
        .iter()
        .filter(|c| filter.as_ref().is_none_or(|f| c.id.to_ascii_lowercase().contains(f) || c.label.to_ascii_lowercase().contains(f)))
        .filter_map(|c| {
            let en = (c.enabled)(s);
            if only && en.is_err() {
                return None;
            }
            let mut o =
                json!({"id": c.id, "label": c.label, "menu": c.menu, "shortcut": c.shortcut, "params": c.params, "enabled": en.is_ok(), "why": en.err()});
            if schemas {
                o["schema"] = super::params_schema(c);
            }
            Some(o)
        })
        .collect();
    Ok(Value::Array(v))
}

fn summary(s: &mut Session, _: &Value) -> Result<Value> {
    // Match project.usedIn's direct layer-source count, with one traversal for the whole
    // inventory instead of scanning every composition again for each project item.
    let mut usage_counts = HashMap::<_, usize>::new();
    for (_, comp) in s.project.comps() {
        for layer in &comp.layers {
            if let Some(source) = layer.source.item() {
                let count = usage_counts.entry(source).or_default();
                *count = count.saturating_add(1);
            }
        }
    }
    let items: Vec<Value> = s
        .project
        .items
        .values()
        .map(|i| {
            let mut o = json!({"id": i.id.0, "name": i.name, "type": i.type_name(), "label": i.label.name(), "parent": i.parent.map(|p| p.0)});
            if !matches!(&i.kind, ItemKind::Folder) {
                o["usageCount"] = json!(usage_counts.get(&i.id).copied().unwrap_or(0));
            }
            if let Some((w, h)) = i.dimensions() {
                o["size"] = json!([w, h]);
            }
            if let Some(d) = i.duration() {
                o["duration"] = json!(d.seconds());
            }
            if let Some(px) = &i.proxy {
                o["proxy"] = json!({"enabled": px.enabled});
            }
            if let ItemKind::Comp(c) = &i.kind {
                o["layers"] = json!(c.layers.len());
                o["frameRate"] = json!(c.frame_rate.as_f64());
            }
            // Footage (or the proxy in use) that shows no picture although its file is there (a
            // codec or profile the decoders lack): why, so an agent can tell the user.
            if let Some(why) = s.footage.item_problem(i) {
                o["problem"] = json!(why);
            }
            o
        })
        .collect();
    let active = s.active_comp_id();
    let open = active.and_then(|id| s.project.comp(id));
    let exists = |layer: LayerId| open.is_some_and(|comp| comp.layer(layer).is_some());
    Ok(json!({
        "path": s.path,
        "dirty": s.is_dirty(),
        "bitDepth": s.project.settings.bit_depth.label(),
        "renderer": super::file::renderer_status(s),
        "items": items,
        "activeComp": active.map(|c| c.0),
        "time": s.time().seconds(),
        "selectedLayers": s.state.selected_layers.iter().filter(|l| exists(**l)).map(|l| l.0).collect::<Vec<_>>(),
        "selectedKeys": s.state.selected_keys.iter().filter(|key| exists(key.layer)).map(|key| json!({"layer": key.layer.0, "prop": key.prop, "time": key.time.seconds()})).collect::<Vec<_>>(),
        "undo": s.history.undo.iter().map(|u| u.0.clone()).collect::<Vec<_>>(),
    }))
}

fn sound_source(l: &Layer, project: &l8engine_project::Project) -> Option<u32> {
    let ItemKind::Footage(f) = &project.item(l.source.item()?)?.kind else { return None };
    if !f.has_audio || f.missing {
        return None;
    }
    let mut hasher = std::hash::DefaultHasher::new();
    std::hash::Hash::hash(&(&f.path, f.duration), &mut hasher);
    Some((std::hash::Hasher::finish(&hasher) as u32).max(1))
}

fn layer_json(l: &Layer, idx: usize, project: &l8engine_project::Project, comp: &l8engine_project::Comp) -> Value {
    json!({
        "id": l.id.0, "index": idx, "name": l.name, "type": l.source.type_name(), "label": l.label.name(),
        "audioOnly": l.source.item().and_then(|id| project.item(id)).is_some_and(|item| matches!(&item.kind, ItemKind::Footage(f) if f.kind == l8engine_project::FootageKind::Audio)),
        "hasAudio": matches!(&l.source, LayerSource::Comp { item } if l8engine_render::audio::comp_has_audio(project, *item)) || l.source.item().and_then(|id| project.item(id)).is_some_and(|item| matches!(&item.kind, ItemKind::Footage(f) if f.has_audio || f.kind == l8engine_project::FootageKind::Audio)),
        "in": l.in_point.seconds(), "out": l.out_point.seconds(), "start": l.start_time.seconds(), "stretch": l.stretch,
        "audioFades": (!l.audio_fades.is_empty()).then_some(l.audio_fades),
        "transitions": super::transitions::layer_json(project, comp, l, false),
        "audioTransitions": super::transitions::layer_json(project, comp, l, true),
        "item": l.source.item().map(|item| item.0), "soundSource": sound_source(l, project), "timeRemapped": l.props.get("timeRemap").is_some(),
        "sourceEnd": super::clips::source_end(project, l).map(l8engine_time::Tick::seconds),
        "blendMode": l.blend_mode.label(), "parent": l.parent.map(|p| p.0),
        "trackMatte": l.track_matte.map(|m| json!({"layer": m.layer.0, "kind": m.kind.label()})),
        "switches": serde_json::to_value(&l.switches).unwrap_or_default(),
        "addon": super::addons::of_layer(project, l),
    })
}

fn comp_info(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    let c = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let name = s.project.item(cid).map(|i| i.name.clone()).unwrap_or_default();
    Ok(json!({
        "id": cid.0, "name": name, "width": c.width, "height": c.height, "frameRate": c.frame_rate.as_f64(), "duration": c.duration.seconds(),
        "timelineTracks": c.timeline_tracks,
        "clipGroups": super::clips::live_groups(c),
        "markers": c.markers.iter().enumerate().map(|(index, m)| json!({
            "index": index, "time": m.time.seconds(), "duration": m.duration.seconds(), "comment": m.comment, "label": m.label.name(),
        })).collect::<Vec<_>>(),
        "guides": c.guides,
        "workArea": [c.work_area.0.seconds(), c.work_area.1.seconds()], "background": c.background,
        "preserveFrameRate": c.preserve_frame_rate, "preserveResolution": c.preserve_resolution,
        "resolution": c.resolution.label(), "resolutionFactor": c.resolution.factor(),
        "addon": super::addons::summary(c),
        "layers": c.layers.iter().enumerate().map(|(i, l)| layer_json(l, i + 1, &s.project, c)).collect::<Vec<_>>(),
    }))
}

/// The path segment that addresses child `i` of `g` (see `l8engine_project::parse_path`): the match
/// id (with `#n` when it is not the first sibling matching it), or `#index` when the match id is not
/// path-safe (effects and other ids containing `.`).
fn segment(g: &PropGroup, i: usize) -> String {
    let c = &g.children[i];
    let m = c.match_id();
    if m.is_empty() || m.contains(['/', '.', '#', '@']) || m.parse::<u64>().is_ok() {
        return format!("#{}", i + 1);
    }
    let n = g.children[..i].iter().filter(|x| x.match_id() == m || x.name().eq_ignore_ascii_case(m)).count() + 1;
    if n == 1 { m.to_string() } else { format!("{m}#{n}") }
}

pub(super) const DEFAULT_LAYER_TREE_DEPTH: usize = 16;

/// Use precisely the same address spelling as the Inspector's property tree.
pub(super) fn property_path(group: &PropGroup, uid: l8engine_project::Uid) -> Option<String> {
    group.children.iter().enumerate().find_map(|(index, node)| {
        let part = segment(group, index);
        if node.uid() == uid {
            return Some(part);
        }
        if let Node::Group(child) = node {
            return property_path(child, uid).map(|path| format!("{part}/{path}"));
        }
        None
    })
}

const TREE_EXPRESSION_TIME: web_time::Duration = web_time::Duration::from_millis(60);

struct TreeEval<'a> {
    ctx: crate::render::EvalCtx<'a>,
    spent: std::cell::Cell<web_time::Duration>,
}

impl TreeEval<'_> {
    fn evaluated(&self, l: &Layer, p: &l8engine_project::Property, value: &l8engine_keyframe::Value) -> Option<Value> {
        let host = self.ctx.expr.filter(|_| p.has_expression())?;
        if self.spent.get() >= TREE_EXPRESSION_TIME {
            return None;
        }
        let started = web_time::Instant::now();
        let evaluated = host.eval(&self.ctx, l, p, value).ok();
        self.spent.set(self.spent.get() + started.elapsed());
        evaluated.map(|value| value.to_json())
    }
}

fn group_json(g: &PropGroup, path: &str, l: &Layer, eval: &TreeEval, depth: usize, max_depth: usize) -> Value {
    let children: Vec<Value> = if depth >= max_depth {
        vec![]
    } else {
        g.children
            .iter()
            .enumerate()
            .map(|(i, c)| {
                let seg = segment(g, i);
                let cpath = if path.is_empty() { seg } else { format!("{path}/{seg}") };
                match c {
                    Node::Prop(p) => {
                        let value = p.value_at(l.layer_time(eval.ctx.time));
                        let mut o = json!({"path": cpath, "uid": p.uid, "match": p.match_id, "name": p.name, "type": p.value.kind_name(), "value": value.to_json()});
                        if let l8engine_keyframe::Value::Text(document) = &value {
                            o["document"] = json!(document);
                        }
                        if !p.keys.is_empty() {
                            o["keys"] = Value::Array(
                                p.keys
                                    .iter()
                                    .map(|k| json!({"time": k.time.seconds(), "value": k.value.to_json(), "in": k.in_interp.label(), "out": k.out_interp.label()}))
                                    .collect()
                            );
                        }
                        if let Some(e) = &p.expr {
                            o["expression"] = json!(e.text);
                            if let Some(evaluated) = eval.evaluated(l, p, &value) {
                                o["evaluated"] = evaluated;
                            }
                        }
                        let options = l.popup_options(p).or_else(|| {
                            if l8engine_effects::is_layer_source(g, p) {
                                return Some(l8engine_effects::LAYER_SOURCE_OPTIONS.map(str::to_string).to_vec().into());
                            }
                            if !cpath.starts_with("contents/") || !matches!(&p.value, l8engine_keyframe::Value::Enum(_)) { return None; }
                            let labels = match p.match_id.as_str() {
                                "blend" => l8engine_color::BlendMode::ALL.iter().map(|mode| mode.label().to_string()).collect(),
                                "direction" => vec!["Original".to_string(), "Reversed".to_string()],
                                _ => return None,
                            };
                            Some(std::borrow::Cow::Owned(labels))
                        });
                        if let Some(opts) = options {
                            o["options"] = super::popup_options(&opts);
                        }
                        o
                    }
                    Node::Group(g) => group_json(g, &cpath, l, eval, depth + 1, max_depth),
                }
            })
            .collect()
    };
    let mut o = json!({"path": path, "uid": g.uid, "match": g.match_id, "name": g.name, "enabled": g.enabled});
    o["children"] = Value::Array(children);
    if depth >= max_depth && !g.children.is_empty() {
        // Not expanded at this `depth`: ask again with a larger one (or for this group's layer).
        o["truncated"] = json!(true);
    }
    match &g.kind {
        GroupKind::Mask { mode, inverted, .. } => {
            o["mask"] = json!({"mode": mode.label(), "inverted": inverted});
        }
        GroupKind::Effect { effect } => {
            o["effect"] = json!(effect);
        }
        _ => {}
    }
    o
}

fn layer_tree(s: &mut Session, p: &Value) -> Result<Value> {
    let (cid, lid) = layer_p(s, p, "layer.tree")?;
    let c = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let idx = c.index_of(lid).unwrap_or(0);
    let l = c.layer(lid).ok_or(EngineError::NoComp)?;
    let depth = p.get("depth").and_then(Value::as_u64).unwrap_or(DEFAULT_LAYER_TREE_DEPTH as u64) as usize;
    let t = p.get("time").and_then(Value::as_f64).map(l8engine_time::Tick::from_seconds_f64).unwrap_or_else(|| s.time());
    let mut o = layer_json(l, idx, &s.project, c);
    o["time"] = json!(t.seconds());
    let ctx = crate::render::EvalCtx { footage: Some(s.footage.as_ref()), expr: s.expr.as_deref(), ..crate::render::EvalCtx::new(&s.project, cid, c, t) };
    let eval = TreeEval { ctx, spent: Default::default() };
    o["properties"] = group_json(&l.props, "", l, &eval, 0, depth);
    Ok(o)
}

/// One command in full, with the JSON Schema of its parameters.
fn describe(s: &mut Session, p: &Value) -> Result<Value> {
    let id = str_p(p, "command").or(str_p(p, "id")).ok_or_else(|| super::bad("command.describe", "missing `command`"))?;
    let c = super::find(id).ok_or_else(|| EngineError::UnknownCommand(id.to_string()))?;
    let en = (c.enabled)(s);
    Ok(json!({
        "id": c.id, "label": c.label, "menu": c.menu, "shortcut": c.shortcut, "params": c.params,
        "schema": super::params_schema(c), "undoable": c.journal, "enabled": en.is_ok(), "why": en.err(),
    }))
}

/// What this build can do: counts agents use to orient themselves, and the parity summary.
fn capabilities(s: &mut Session, _: &Value) -> Result<Value> {
    let fx = l8engine_effects::registry();
    let formats: Vec<Value> = s.exporter.as_ref().map(|e| e.formats().iter().map(|f| json!(format!("{f:?}"))).collect()).unwrap_or_default();
    Ok(json!({
        "version": env!("CARGO_PKG_VERSION"),
        "commands": super::command_specs().len(),
        "effects": {"total": fx.len(), "gpu": fx.iter().filter(|e| e.gpu).count(), "float": fx.iter().filter(|e| e.float).count()},
        "export": formats,
        "import": s.importer.is_some(),
        "expressions": s.expr.is_some(),
        "scripting": s.script.is_some(),
        "gpu": s.accel.is_some(),
        "parity": {
            "target": "Adobe After Effects 2026",
            "summary": PARITY,
            "doc": "docs/target-app-parity.md",
        },
    }))
}

/// The headline of `docs/target-app-parity.md` (kept in sync by hand at each re-measure).
const PARITY: &str = "≈91% feature breadth and ≈45% ready for real work (estimated parity with After Effects 2026 26.5, stage alpha); all After Effects effects present (307 registered)";

fn state(s: &mut Session, _: &Value) -> Result<Value> {
    Ok(serde_json::to_value(&s.state).unwrap_or_default())
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!("command.list", "List Commands", "{filter?, enabledOnly?, schemas? (add each command's params JSON Schema)}", list),
        query!("command.describe", "Describe Command", "{command} → id, label, menu, shortcut, params doc, JSON `schema`, enabled", describe),
        query!("app.capabilities", "App Capabilities", "{} → version, command/effect counts, export formats, parity summary", capabilities),
        query!("project.summary", "Project Summary", "{}", summary),
        query!("comp.info", "Composition Info", "{comp?}", comp_info),
        query!("layer.tree", "Layer Property Tree", "{layer?, comp?, depth?, time? (comp s)} → nodes with `path`", layer_tree),
        query!("editor.state", "Editor State", "{}", state),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use l8engine_project::ItemId;

    #[test]
    fn the_summary_leaves_out_selected_layers_the_open_composition_no_longer_has() {
        let mut s = Session::default();
        let first = s.execute("comp.new", json!({"width": 100, "height": 100})).unwrap()["comp"].clone();
        let kept = s.execute("layer.newSolid", json!({})).unwrap()["layer"].clone();
        s.execute("layer.select", json!({"layers": [kept]})).unwrap();
        s.state.selected_layers.push(LayerId(9999));
        assert_eq!(s.execute("project.summary", json!({})).unwrap()["selectedLayers"], json!([kept]));
        s.execute("comp.new", json!({"width": 100, "height": 100})).unwrap();
        let other = s.state.active_comp;
        s.state.selected_layers = vec![LayerId(kept.as_u64().unwrap())];
        assert_eq!(s.execute("project.summary", json!({})).unwrap()["selectedLayers"], json!([]));
        assert_ne!(json!(other.unwrap().0), first);
        s.state.active_comp = None;
        assert_eq!(s.execute("project.summary", json!({})).unwrap()["selectedLayers"], json!([]));
    }

    #[test]
    fn the_summary_names_no_open_composition_that_is_gone() {
        let mut s = Session::default();
        s.execute("comp.new", json!({"width": 100, "height": 100})).unwrap();
        assert_eq!(s.execute("project.summary", json!({})).unwrap()["activeComp"], json!(s.state.active_comp.unwrap().0));
        s.state.active_comp = Some(ItemId(9999));
        assert_eq!(s.execute("project.summary", json!({})).unwrap()["activeComp"], json!(null));
    }
}
