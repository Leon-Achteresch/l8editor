import type { TimelineProps } from "../types/timeline";
import type { TimelineTrack } from "../types/timeline-track";
import { assignTimelineClip, resolveTimelineTracks } from "../lib/timeline-tracks";

export function useTimelineTracks({ comp, execute }: Pick<TimelineProps, "comp" | "execute">) {
  const tracks = resolveTimelineTracks(comp?.timelineTracks ?? [], comp?.layers ?? []);
  const saveTracks = (next: TimelineTrack[], clip?: Record<string, unknown>) =>
    execute("comp.setTimelineTracks", { comp: comp?.id, tracks: next, ...(clip ? { clip } : {}) });
  const addTrack = (kind: TimelineTrack["kind"]) => {
    const next = [...tracks, { id: crypto.randomUUID(), name: kind === "audio" ? "Audio" : "Video", kind, layers: [] }];
    void saveTracks([...next.filter((track) => track.kind === "video"), ...next.filter((track) => track.kind === "audio")]);
  };
  const dropClip = (layer: number, target: string, time: number) => {
    const clip = comp?.layers.find((item) => item.id === layer);
    const track = tracks.find((item) => item.id === target);
    if (!clip || !track) return;
    void saveTracks(assignTimelineClip(tracks, layer, target), { layer, time });
  };
  const updateClip = (layer: number, target: string, start: number, end: number) =>
    saveTracks(assignTimelineClip(tracks, layer, target), { layer, in: start, out: end });
  return { tracks, addTrack, dropClip, updateClip };
}
