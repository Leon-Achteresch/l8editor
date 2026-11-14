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

export function timelineTrackLabel(tracks: TimelineTrack[], index: number): string {
  const track = tracks[index];
  if (track.kind === "audio") return `A${tracks.slice(0, index + 1).filter((item) => item.kind === "audio").length}`;
  return `V${tracks.slice(index).filter((item) => item.kind === "video").length}`;
}
