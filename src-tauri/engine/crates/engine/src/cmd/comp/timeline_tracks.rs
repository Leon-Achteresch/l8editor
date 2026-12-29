mod overwrite;

use std::collections::HashSet;

use l8engine_project::{Comp, ItemId, LayerId, TimelineTrack, TimelineTrackKind};
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::{EngineError, Result, Session, bad, comp_id};
use crate::cmd::{addons, app_more::grouped};

const LONGEST_COMPOSITION: f64 = 86_400.0;

fn move_group(s: &Session, comp: &mut Comp, cid: ItemId, id: LayerId) -> Vec<LayerId> {
    let start = |comp: &Comp| comp.layer(id).map_or(Tick::ZERO, |layer| layer.start_time);
    let by = start(comp) - s.project.comp(cid).map_or(Tick::ZERO, start);
    if by == Tick::ZERO {
        return vec![];
    }
    let mates: Vec<LayerId> = crate::cmd::clips::expand_groups(comp, &[id]).into_iter().filter(|mate| *mate != id).collect();
    let mut moved = vec![];
    for layer in comp.layers.iter_mut_where(|layer| mates.contains(&layer.id) && !layer.switches.locked) {
        layer.in_point += by;
        layer.out_point += by;
        layer.start_time += by;
        moved.push(layer.id);
    }
    moved
}

fn group_reach(comp: &Comp, id: LayerId) -> Option<(Tick, Tick)> {
    let mates: Vec<LayerId> = crate::cmd::clips::expand_groups(comp, &[id]).into_iter().filter(|mate| *mate != id).collect();
    let moving = || comp.layers.iter().filter(|layer| mates.contains(&layer.id) && !layer.switches.locked);
    let first = moving().map(|layer| layer.in_point).min()?;
    let last_that_fits = moving().map(|layer| layer.out_point).filter(|end| *end <= comp.duration).max().unwrap_or(Tick::ZERO);
    Some(((Tick::ZERO - first).min(Tick::ZERO), comp.duration - last_that_fits))
}

pub(super) fn set(s: &mut Session, p: &Value) -> Result<Value> {
    let pulled = p.get("clip").filter(|clip| extends(clip)).and_then(|clip| clip.get("layer")).and_then(Value::as_u64).map(LayerId);
    let Some(id) = pulled else { return place(s, p) };
    let cid = comp_id(s, p)?;
    grouped(s, "Timeline Tracks", |s| {
        let placed = place(s, p)?;
        addons::reach(s, cid, &[id])?;
        Ok(placed)
    })
}

fn extends(clip: &Value) -> bool {
    clip.get("extend").and_then(Value::as_bool).unwrap_or(false)
}

fn place(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    let mut tracks: Vec<TimelineTrack> =
        serde_json::from_value(p.get("tracks").cloned().unwrap_or(Value::Null)).map_err(|_| bad("comp.setTimelineTracks", "invalid tracks"))?;
    if tracks.len() > 1000 {
        return Err(bad("comp.setTimelineTracks", "too many tracks"));
    }
    let mut comp = s.project.comp(cid).ok_or(EngineError::NoComp)?.clone();
    if let Some(clip) = p.get("clip") {
        let id = clip.get("layer").and_then(Value::as_u64).map(LayerId).ok_or_else(|| bad("comp.setTimelineTracks", "clip layer required"))?;
        let frame_rate = comp.frame_rate;
        let duration = comp.duration;
        let reach = group_reach(&comp, id);
        let layer = comp.layers.find_mut(|layer| layer.id == id).ok_or_else(|| bad("comp.setTimelineTracks", "unknown clip"))?;
        if layer.switches.locked {
            return Err(bad("comp.setTimelineTracks", "clip is locked"));
        }
        let already_overruns = layer.out_point > duration;
        let latest_out = if extends(clip) { LONGEST_COMPOSITION } else { duration.max(layer.out_point).seconds() };
        if let Some(time) = clip.get("time") {
            let time = time
                .as_f64()
                .filter(|time| time.is_finite() && *time >= 0.0 && *time <= duration.seconds())
                .ok_or_else(|| bad("comp.setTimelineTracks", "invalid clip time"))?;
            let requested = l8engine_time::Tick::from_seconds_f64(time);
            let mut target = frame_rate.snap_nearest(requested);
            let latest_start = duration - (layer.out_point - layer.in_point);
            // A clip retained from another frame rate may fit at the pointer but overrun after rounding.
            // Explicit trims below set their own edges and are validated after the move.
            if requested <= latest_start && target > latest_start && clip.get("in").is_none() && clip.get("out").is_none() {
                target = frame_rate.snap(latest_start);
            }
            let wanted = target - layer.in_point;
            let delta = reach.map_or(wanted, |(earliest, latest)| wanted.clamp(earliest, latest));
            layer.in_point += delta;
            layer.out_point += delta;
            layer.start_time += delta;
        }
        for (key, point) in [("in", &mut layer.in_point), ("out", &mut layer.out_point)] {
            if let Some(time) = clip.get(key) {
                let time = time
                    .as_f64()
                    .filter(|time| time.is_finite() && *time >= 0.0 && *time <= latest_out)
                    .ok_or_else(|| bad("comp.setTimelineTracks", "invalid trim time"))?;
                *point = frame_rate.snap_nearest(l8engine_time::Tick::from_seconds_f64(time));
            }
        }
        if layer.out_point - layer.in_point < frame_rate.tick_of(1) {
            return Err(bad("comp.setTimelineTracks", "a clip needs at least one frame"));
        }
        if layer.out_point > duration && !already_overruns && !extends(clip) {
            return Err(bad("comp.setTimelineTracks", "clip must fit inside the composition"));
        }
    }
    let mut next_id = s.project.next_id;
    let mut removed = vec![];
    if let Some(id) = p.get("clip").and_then(|clip| clip.get("layer")).and_then(Value::as_u64).map(LayerId) {
        let followers = move_group(s, &mut comp, cid, id);
        for moved in std::iter::once(id).chain(followers) {
            if tracks.iter().any(|track| track.layers.contains(&moved)) || moved == id {
                removed.extend(overwrite::clear_destination(&mut comp, &mut tracks, moved, &mut next_id)?);
            }
        }
    }
    let mut track_ids = HashSet::new();
    let mut layer_ids = HashSet::new();
    let mut audio_started = false;
    for track in &tracks {
        if track.id.is_empty()
            || track.id.len() > 128
            || !track_ids.insert(&track.id)
            || track.name.trim().is_empty()
            || track.name.chars().count() > 80
            || track.name.chars().any(char::is_control)
        {
            return Err(bad("comp.setTimelineTracks", "invalid or duplicate track"));
        }
        if track.kind == TimelineTrackKind::Audio {
            audio_started = true;
        } else if audio_started {
            return Err(bad("comp.setTimelineTracks", "visual tracks must be above audio tracks"));
        }
        let mut clips = Vec::new();
        for id in &track.layers {
            if !layer_ids.insert(*id) {
                return Err(bad("comp.setTimelineTracks", "a clip can belong to only one track"));
            }
            let layer = comp.layer(*id).ok_or_else(|| bad("comp.setTimelineTracks", "unknown layer"))?;
            let audio_only = layer
                .source
                .item()
                .and_then(|id| s.project.item(id))
                .is_some_and(|item| matches!(&item.kind, l8engine_project::ItemKind::Footage(f) if f.kind == l8engine_project::FootageKind::Audio));
            if audio_only != (track.kind == TimelineTrackKind::Audio) {
                return Err(bad("comp.setTimelineTracks", "incompatible clip and track"));
            }
            clips.push(layer);
        }
        clips.sort_by_key(|layer| layer.in_point);
        if clips.windows(2).any(|pair| pair[0].out_point > pair[1].in_point) {
            return Err(bad("comp.setTimelineTracks", "clips on one track must not overlap"));
        }
    }
    let children: Vec<LayerId> = comp.layers.iter().filter(|layer| layer.parent.is_some_and(|id| removed.contains(&id))).map(|layer| layer.id).collect();
    let fixes = crate::cmd::layer::parent_fixes(s, cid, &children, None);
    s.edit("Timeline Tracks", None, |project, state| {
        let target = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        let order: Vec<LayerId> = tracks.iter().flat_map(|track| track.layers.iter().copied()).collect();
        comp.layers.sort_by_key(|layer| order.iter().position(|id| *id == layer.id).unwrap_or(order.len()));
        comp.timeline_tracks = tracks;
        *target = comp;
        for fix in &fixes {
            if let Some(layer) = target.layers.find_mut(|layer| layer.id == fix.layer) {
                fix.apply(layer);
                layer.parent = None;
            }
        }
        for layer in target.layers.iter_mut_where(|layer| layer.track_matte.is_some_and(|matte| removed.contains(&matte.layer))) {
            layer.track_matte = None;
        }
        project.next_id = next_id;
        state.selected_layers.retain(|id| !removed.contains(id));
        Ok(())
    })?;
    Ok(json!(true))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn timeline_tracks_store_multiple_text_clips_and_undo_atomically() {
        let mut s = Session::default();
        s.execute("comp.new", json!({"duration": 10, "frameRate": 30})).unwrap();
        let a = s.execute("layer.newText", json!({"text": "Intro"})).unwrap()["layer"].as_u64().unwrap();
        s.execute("layer.timing", json!({"layers": [a], "in": 0, "out": 3})).unwrap();
        let b = s.execute("layer.newText", json!({"text": "Outro"})).unwrap()["layer"].as_u64().unwrap();
        s.execute("layer.timing", json!({"layers": [b], "in": 3, "out": 6})).unwrap();
        s.execute(
            "comp.setTimelineTracks",
            json!({"tracks": [
                {"id": "v1", "name": "Titel und Video", "kind": "video", "layers": [a, b]}
            ]}),
        )
        .unwrap();
        let info = s.execute("comp.info", json!({})).unwrap();
        assert_eq!(info["timelineTracks"][0]["layers"], json!([a, b]));
        let cid = comp_id(&s, &json!({})).unwrap();
        let serialized = serde_json::to_string(s.project.comp(cid).unwrap()).unwrap();
        let restored: l8engine_project::Comp = serde_json::from_str(&serialized).unwrap();
        assert_eq!(restored.timeline_tracks[0].layers, vec![LayerId(a), LayerId(b)]);
        s.execute(
            "comp.setTimelineTracks",
            json!({
                "tracks": [{"id": "v1", "name": "Titel und Video", "kind": "video", "layers": [a, b]}],
                "clip": {"layer": b, "time": 5}
            }),
        )
        .unwrap();
        assert_eq!(s.execute("comp.info", json!({})).unwrap()["layers"][1]["in"], json!(5.0));
        assert!(s.undo());
        assert_eq!(s.execute("comp.info", json!({})).unwrap()["layers"][1]["in"], json!(3.0));
        assert!(s.undo());
        assert!(s.project.comp(cid).unwrap().timeline_tracks.is_empty());
    }

    #[test]
    fn timeline_tracks_overwrite_splits_the_destination_and_undo_restores_it() {
        let mut s = Session::default();
        s.execute("comp.new", json!({"duration": 10, "frameRate": 30})).unwrap();
        let background = s.execute("layer.newText", json!({"text": "Long clip"})).unwrap()["layer"].as_u64().unwrap();
        let moved = s.execute("layer.newText", json!({"text": "Insert"})).unwrap()["layer"].as_u64().unwrap();
        s.execute("layer.timing", json!({"layers": [moved], "in": 0, "out": 2})).unwrap();
        s.execute(
            "comp.setTimelineTracks",
            json!({
                "tracks": [{"id": "v1", "name": "Video", "kind": "video", "layers": [background, moved]}],
                "clip": {"layer": moved, "time": 3}
            }),
        )
        .unwrap();
        let info = s.execute("comp.info", json!({})).unwrap();
        let layers = info["layers"].as_array().unwrap();
        assert_eq!(layers.len(), 3);
        assert_eq!(layers[0]["in"], json!(0.0));
        assert_eq!(layers[0]["out"], json!(3.0));
        assert_eq!(layers[1]["in"], json!(3.0));
        assert_eq!(layers[1]["out"], json!(5.0));
        assert_eq!(layers[2]["in"], json!(5.0));
        assert_eq!(layers[2]["out"], json!(10.0));
        assert_ne!(layers[0]["id"], layers[2]["id"]);
        assert!(s.undo());
        let restored = s.execute("comp.info", json!({})).unwrap();
        assert_eq!(restored["layers"].as_array().unwrap().len(), 2);
        let old = restored["layers"].as_array().unwrap().iter().find(|layer| layer["id"] == background).unwrap();
        assert_eq!(old["out"], json!(10.0));
    }

    #[test]
    fn timeline_tracks_snap_a_valid_drop_to_the_last_fitting_frame_without_shortening_the_clip() {
        for rate in [24.0, 24_000.0 / 1001.0] {
            let mut s = Session::default();
            s.execute("comp.new", json!({"duration": 5, "frameRate": 30})).unwrap();
            let id = s.execute("layer.newText", json!({"text": "Mixed rate"})).unwrap()["layer"].as_u64().unwrap();
            s.execute("layer.timing", json!({"layers": [id], "out": 2.3})).unwrap();
            s.execute("comp.settings", json!({"frameRate": rate})).unwrap();
            let cid = comp_id(&s, &json!({})).unwrap();
            let before = s.project.clone();
            let comp = before.comp(cid).unwrap();
            let original = comp.layer(LayerId(id)).unwrap();
            let tracks = json!([{"id": "v1", "name": "Video", "kind": "video", "layers": [id]}]);
            assert!(s.execute("comp.setTimelineTracks", json!({"tracks": tracks, "clip": {"layer": id, "time": 2.8}})).is_err());
            assert!(s.project.same_content(&before));

            s.execute("comp.setTimelineTracks", json!({"tracks": tracks, "clip": {"layer": id, "time": 2.7}})).unwrap();
            let moved = s.project.comp(cid).unwrap().layer(LayerId(id)).unwrap();
            assert_eq!(moved.in_point, comp.frame_rate.tick_of(64));
            assert_eq!(moved.out_point - moved.in_point, original.out_point - original.in_point);
            assert_eq!(moved.start_time - moved.in_point, original.start_time - original.in_point);
            assert!(s.undo());
            assert!(s.project.same_content(&before));

            s.execute("comp.setTimelineTracks", json!({"tracks": tracks, "clip": {"layer": id, "time": 2.7, "out": 4.8}})).unwrap();
            let trimmed = s.project.comp(cid).unwrap().layer(LayerId(id)).unwrap();
            assert_eq!(trimmed.in_point, comp.frame_rate.tick_of(65));
        }
    }

    #[test]
    fn a_group_with_long_music_moves_only_as_far_as_its_other_clips_fit() {
        let mut s = Session::default();
        s.execute("comp.new", json!({"duration": 60, "frameRate": 30})).unwrap();
        let mut clip = |start: f64, end: f64| {
            let id = s.execute("layer.newText", json!({"text": "Clip"})).unwrap()["layer"].as_u64().unwrap();
            s.execute("layer.timing", json!({"layers": [id], "in": start, "out": end})).unwrap();
            id
        };
        let (title, music, late) = (clip(0.0, 2.0), clip(0.0, 60.0), clip(20.0, 25.0));
        s.execute("comp.settings", json!({"duration": 30})).unwrap();
        s.execute("clip.group", json!({"layers": [title, music, late]})).unwrap();
        let tracks: Vec<_> = [title, music, late].iter().map(|id| json!({"id": format!("t{id}"), "name": "T", "kind": "video", "layers": [id]})).collect();
        s.execute("comp.setTimelineTracks", json!({"tracks": tracks, "clip": {"layer": title, "time": 20}})).unwrap();
        let info = s.execute("comp.info", json!({})).unwrap();
        let start = |id: u64| info["layers"].as_array().unwrap().iter().find(|layer| layer["id"] == id).unwrap()["in"].clone();
        assert_eq!((start(title), start(music), start(late)), (json!(5.0), json!(5.0), json!(25.0)));
    }

    #[test]
    fn music_longer_than_the_composition_can_be_moved_and_trimmed() {
        let mut s = Session::default();
        s.execute("comp.new", json!({"duration": 60, "frameRate": 30})).unwrap();
        let id = s.execute("layer.newText", json!({"text": "Music"})).unwrap()["layer"].as_u64().unwrap();
        s.execute("comp.settings", json!({"duration": 30})).unwrap();
        s.execute("layer.timing", json!({"layers": [id], "out": 60})).unwrap();
        let tracks = json!([{"id": "a", "name": "Music", "kind": "video", "layers": [id]}]);
        s.execute("comp.setTimelineTracks", json!({"tracks": tracks, "clip": {"layer": id, "time": 4}})).unwrap();
        let layer = s.execute("comp.info", json!({})).unwrap()["layers"][0].clone();
        assert_eq!((layer["in"].clone(), layer["out"].clone()), (json!(4.0), json!(64.0)));
        s.execute("comp.setTimelineTracks", json!({"tracks": tracks, "clip": {"layer": id, "out": 30}})).unwrap();
        assert!(s.execute("comp.setTimelineTracks", json!({"tracks": tracks, "clip": {"layer": id, "time": 10}})).is_err());
    }

    #[test]
    fn timeline_tracks_reject_overlap_and_incompatible_tracks_without_mutation() {
        let mut s = Session::default();
        s.execute("comp.new", json!({"duration": 10})).unwrap();
        let a = s.execute("layer.newText", json!({"text": "A"})).unwrap()["layer"].as_u64().unwrap();
        let b = s.execute("layer.newText", json!({"text": "B"})).unwrap()["layer"].as_u64().unwrap();
        let before = s.project.clone();
        for tracks in [
            json!([{"id": "v1", "name": "Video", "kind": "video", "layers": [a, b]}]),
            json!([{"id": "a1", "name": "Audio", "kind": "audio", "layers": [a]}]),
            json!([{"id": "v1", "name": "Video", "kind": "video", "layers": [a, a]}]),
        ] {
            assert!(s.execute("comp.setTimelineTracks", json!({"tracks": tracks})).is_err());
            assert!(s.project.same_content(&before));
        }
    }
}
