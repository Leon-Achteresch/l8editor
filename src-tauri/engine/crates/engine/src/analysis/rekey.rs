use l8engine_effects::camera_tracker::TRACKS_KEY;
use l8engine_effects::roto::INPUT_KEY;
use l8engine_effects::warp_stab::ANALYSIS_KEY;
use l8engine_project::{ItemId, Layer, Project, PropGroup, Uid};

use crate::keyframe::Value;
use crate::{camera_track, roto, warp};

pub fn rekey_analyses(before: &Project, after: &mut Project) {
    let comps: Vec<ItemId> = before.comps().map(|(id, _)| *id).collect();
    for comp in comps {
        let Some(old) = before.comp(comp) else { continue };
        for layer in old.layers.iter() {
            for group in layer.effects().into_iter().flat_map(|effects| effects.groups()) {
                rekey(before, after, comp, layer, group);
            }
        }
    }
}

fn rekey(before: &Project, after: &mut Project, comp: ItemId, layer: &Layer, group: &PropGroup) {
    let Some((id, key)) = analysis_key(before, comp, layer, group.uid) else { return };
    if !matches!(group.prop(id).map(|prop| &prop.value), Some(Value::Str(stored)) if *stored == key) {
        return;
    }
    let Some(next) = after.comp(comp).and_then(|c| c.layer(layer.id)).and_then(|l| analysis_key(after, comp, l, group.uid)) else { return };
    if let Some(prop) = after.comp_mut(comp).and_then(|c| c.layer_mut(layer.id)).and_then(|l| l.props.find_group_mut(group.uid)).and_then(|g| g.prop_mut(id)) {
        prop.value = Value::Str(next.1);
    }
}

fn analysis_key(project: &Project, comp: ItemId, layer: &Layer, uid: Uid) -> Option<(&'static str, String)> {
    let group = layer.props.find_group(uid)?;
    if warp::is_warp(group) {
        return Some((ANALYSIS_KEY, warp::signature(project, comp, layer)));
    }
    if camera_track::is_tracker(group) {
        return Some((TRACKS_KEY, camera_track::tracks_key(project, comp, layer, group)));
    }
    (roto::is_roto(group) || roto::is_object_matte(group)).then(|| (INPUT_KEY, roto::input_key(project, comp, layer, uid)))
}
