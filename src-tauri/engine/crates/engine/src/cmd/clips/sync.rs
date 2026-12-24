use std::collections::{HashMap, HashSet};

use l8engine_project::{Comp, FootageKind, ItemId, ItemKind, Layer, LayerId, Project};
use l8engine_time::Tick;

use crate::cmd::audio_tools::is_beat;

pub(super) const UNSAVED_TRACK: &str = "layer-";

pub(super) type Tracks = HashMap<LayerId, usize>;

pub(super) fn tracks(comp: &Comp) -> Tracks {
    let mut out = HashMap::new();
    for (index, track) in comp.timeline_tracks.iter().enumerate() {
        for id in &track.layers {
            out.entry(*id).or_insert(index);
        }
    }
    let first_free = comp.timeline_tracks.len();
    for (index, layer) in comp.layers.iter().enumerate() {
        out.entry(layer.id).or_insert(first_free + index);
    }
    out
}

pub(super) fn track_index(comp: &Comp, tracks: &Tracks, id: &str) -> Option<usize> {
    let alone = || id.strip_prefix(UNSAVED_TRACK)?.trim_end_matches('+').parse().ok().map(LayerId);
    comp.timeline_tracks.iter().position(|track| track.id == id).or_else(|| tracks.get(&alone()?).copied())
}

pub(super) fn overlaps(comp: &Comp, tracks: &Tracks) -> usize {
    let mut spans: Vec<(usize, Tick, Tick)> =
        comp.layers.iter().filter_map(|layer| tracks.get(&layer.id).map(|track| (*track, layer.in_point, layer.out_point))).collect();
    spans.sort_unstable();
    spans.windows(2).filter(|pair| pair[0].0 == pair[1].0 && pair[0].2 > pair[1].1).count()
}

pub(crate) fn leave_overlapped_tracks(comp: &mut Comp, changed: &[LayerId]) {
    let spans: HashMap<LayerId, (Tick, Tick)> = comp.layers.iter().map(|layer| (layer.id, (layer.in_point, layer.out_point))).collect();
    for id in changed {
        let Some((from, to)) = spans.get(id).copied() else { continue };
        let hit = |other: &LayerId| other != id && spans.get(other).is_some_and(|(start, end)| *start < to && from < *end);
        for track in comp.timeline_tracks.iter_mut().filter(|track| track.layers.contains(id) && track.layers.iter().any(hit)) {
            track.layers.retain(|other| other != id);
        }
    }
}

pub(super) fn is_clip(layer: &Layer) -> bool {
    layer.source.is_av()
}

pub(super) fn shift(layer: &mut Layer, by: Tick) {
    layer.start_time += by;
    layer.in_point += by;
    layer.out_point += by;
}

pub(super) fn own_tracks(comp: &Comp, tracks: &Tracks, ids: &[LayerId]) -> HashSet<usize> {
    super::groups::expand(comp, ids).iter().filter_map(|id| tracks.get(id).copied()).collect()
}

fn followers(comp: &Comp, tracks: &Tracks, from: Tick, own: Option<&HashSet<usize>>) -> HashSet<LayerId> {
    comp.layers
        .iter()
        .filter(|layer| layer.in_point >= from && !layer.switches.locked)
        .filter(|layer| own.is_none_or(|own| tracks.get(&layer.id).is_some_and(|track| own.contains(track))))
        .map(|layer| layer.id)
        .collect()
}

fn room_before(comp: &Comp, tracks: &Tracks, moves: &HashSet<LayerId>, limit: Tick) -> Tick {
    let mut ends: HashMap<usize, Vec<(Tick, Tick)>> = HashMap::new();
    for layer in comp.layers.iter().filter(|layer| !moves.contains(&layer.id)) {
        if let Some(track) = tracks.get(&layer.id) {
            ends.entry(*track).or_default().push((layer.in_point, layer.out_point));
        }
    }
    comp.layers
        .iter()
        .filter(|layer| moves.contains(&layer.id))
        .filter_map(|layer| {
            let blocked = ends.get(tracks.get(&layer.id)?)?;
            blocked.iter().filter(|(start, _)| *start < layer.in_point).map(|(_, end)| layer.in_point - *end).min()
        })
        .fold(limit, Tick::min)
        .max(Tick::ZERO)
}

pub(super) fn music(project: &Project, comp: ItemId) -> HashSet<LayerId> {
    let sound_only = |item: ItemId| matches!(project.item(item).map(|item| &item.kind), Some(ItemKind::Footage(f)) if f.kind == FootageKind::Audio);
    let layers = project.comp(comp).into_iter().flat_map(|comp| comp.layers.iter());
    layers.filter(|layer| layer.source.item().is_some_and(sound_only)).map(|layer| layer.id).collect()
}

fn music_stays(comp: &Comp, music: &HashSet<LayerId>, moving: &HashSet<LayerId>, from: Tick, to: Tick) -> bool {
    comp.layers.iter().any(|layer| music.contains(&layer.id) && !moving.contains(&layer.id) && layer.in_point <= from && layer.out_point > to)
}

#[derive(Default)]
pub(crate) struct Ripple {
    pub(super) music: HashSet<LayerId>,
    pub(super) cuts: Vec<(Tick, Tick)>,
}

impl Ripple {
    pub(super) fn new(project: &Project, comp: ItemId) -> Self {
        Self { music: music(project, comp), cuts: vec![] }
    }
}

#[derive(Default)]
pub(super) struct Closed {
    pub moved: usize,
    pub by: Tick,
    pub all_tracks: bool,
}

pub(super) fn close(comp: &mut Comp, tracks: &Tracks, (from, to): (Tick, Tick), own: &HashSet<usize>, ripple: &mut Ripple) -> Closed {
    let gap = to - from;
    if gap <= Tick::ZERO {
        return Closed::default();
    }
    let everything = followers(comp, tracks, to, None);
    let all_tracks = room_before(comp, tracks, &everything, gap) >= gap;
    let moving = if all_tracks { everything } else { followers(comp, tracks, to, Some(own)) };
    let by = if all_tracks { gap } else { room_before(comp, tracks, &moving, gap) };
    if by == Tick::ZERO {
        return Closed { all_tracks, ..Closed::default() };
    }
    for layer in comp.layers.iter_mut_where(|layer| moving.contains(&layer.id)) {
        shift(layer, Tick::ZERO - by);
    }
    if all_tracks {
        ripple.cuts.push((from, to));
        let beats_stay = music_stays(comp, &ripple.music, &moving, from, to);
        for marker in comp.markers.iter_mut().filter(|marker| !(beats_stay && is_beat(marker))) {
            if marker.time >= to {
                marker.time = marker.time - by;
            } else if marker.time > from {
                marker.time = from;
            }
        }
    }
    Closed { moved: moving.len(), by, all_tracks }
}

pub(super) fn open(comp: &mut Comp, tracks: &Tracks, at: Tick, by: Tick, own: &HashSet<usize>, keep: &[LayerId], music: &HashSet<LayerId>) {
    if by <= Tick::ZERO {
        return;
    }
    let mut clips_on: HashMap<usize, usize> = HashMap::new();
    for track in tracks.values() {
        *clips_on.entry(*track).or_default() += 1;
    }
    let locked_later = comp.layers.iter().any(|layer| {
        layer.switches.locked && layer.in_point >= at && tracks.get(&layer.id).and_then(|track| clips_on.get(track)).is_some_and(|count| *count > 1)
    });
    let mut moving = followers(comp, tracks, at, locked_later.then_some(own));
    moving.retain(|id| !keep.contains(id));
    for layer in comp.layers.iter_mut_where(|layer| moving.contains(&layer.id)) {
        shift(layer, by);
    }
    if !locked_later {
        let beats_stay = music_stays(comp, music, &moving, at, at);
        for marker in comp.markers.iter_mut().filter(|marker| marker.time >= at && !(beats_stay && is_beat(marker))) {
            marker.time = marker.time + by;
        }
    }
    let end =
        comp.layers.iter().filter(|layer| moving.contains(&layer.id) || keep.contains(&layer.id)).map(|layer| layer.out_point).max().unwrap_or(comp.duration);
    if end > comp.duration {
        if comp.work_area.1 == comp.duration {
            comp.work_area.1 = end;
        }
        comp.duration = end;
    }
}
