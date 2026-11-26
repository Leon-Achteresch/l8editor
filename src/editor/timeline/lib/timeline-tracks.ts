import type { TimelineClip, TimelineTrack } from "../types/timeline-track";

export function resolveTimelineTracks(saved: TimelineTrack[], clips: TimelineClip[]): TimelineTrack[] {
  const existing = new Set(clips.map((clip) => clip.id));
  const assigned = new Set<number>();
  const tracks = saved.map((track) => ({
    ...track,
    layers: track.layers.filter((id) => {
      if (!existing.has(id) || assigned.has(id)) return false;
      assigned.add(id);
      return true;
    }),
  }));
  for (const clip of clips) {
    if (assigned.has(clip.id)) continue;
    const kind = clip.audioOnly ? "audio" : "video";
    tracks.push({ id: `layer-${clip.id}`, name: clip.name, kind, layers: [clip.id] });
  }
  return [...tracks.filter((track) => track.kind === "video"), ...tracks.filter((track) => track.kind === "audio")];
}

export function assignTimelineClip(tracks: TimelineTrack[], layer: number, target: string): TimelineTrack[] {
  return tracks.map((track) => ({
    ...track,
    layers: [...track.layers.filter((id) => id !== layer), ...(track.id === target ? [layer] : [])],
  }));
}

export function timelineTrackLabels(tracks: TimelineTrack[]) {
  let video = tracks.filter(track => track.kind === "video").length;
  let audio = 0;
  return tracks.map(track => track.kind === "audio" ? `A${++audio}` : `V${video--}`);
}

export function timelineClipsByTrack(tracks: TimelineTrack[], clips: TimelineClip[]) {
  const buckets = tracks.map((): TimelineClip[] => []);
  const trackByLayer = new Map<number, number>();
  tracks.forEach((track, index) => {
    for (const id of track.layers) trackByLayer.set(id, index);
  });
  // The composition stack determines paint order when clips overlap.
  for (const clip of clips) {
    const index = trackByLayer.get(clip.id);
    if (index !== undefined) buckets[index].push(clip);
  }
  return buckets;
}
