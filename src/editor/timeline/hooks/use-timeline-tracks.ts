import { useMemo } from "react";
import type { TimelineProps } from "../types/timeline";
import type { TimelineClip, TimelineTrack } from "../types/timeline-track";
import { assignTimelineClip, resolveTimelineTracks, timelineClipsByTrack, timelineTrackLabels } from "../lib/timeline-tracks";

export function useTimelineTracks({ comp, execute }: Pick<TimelineProps, "comp" | "execute">) {
  const saved = comp?.timelineTracks;
  const layers = comp?.layers;
  const tracks = useMemo(() => resolveTimelineTracks(saved ?? [], layers ?? []), [saved, layers]);
  const labels = useMemo(() => timelineTrackLabels(tracks), [tracks]);
  const clips = useMemo(() => timelineClipsByTrack(tracks, layers ?? []), [tracks, layers]);
  const saveTracks = (next: TimelineTrack[], clip?: Record<string, unknown>) =>
    execute("comp.setTimelineTracks", { comp: comp?.id, tracks: next, ...(clip ? { clip } : {}) });
  const addTrack = (kind: TimelineTrack["kind"]) => {
    const next = [...tracks, { id: crypto.randomUUID(), name: kind === "audio" ? "Audio" : "Video", kind, layers: [] }];
    void saveTracks([...next.filter((track) => track.kind === "video"), ...next.filter((track) => track.kind === "audio")]);
  };
  const dropClip = (layer: number, target: string, time: number) => {
    const clip = comp?.layers.find((item) => item.id === layer);
    const track = tracks.find((item) => item.id === target);
    if (!comp || !clip || !track || clip.switches?.locked || !Number.isFinite(time) || comp.frameRate <= 0) return;
    if ((track.kind === "audio") !== Boolean(clip.audioOnly)) return;
    const latestStart = Math.max(0, comp.duration - (clip.out - clip.in));
    const snappedTime = Math.max(0, Math.min(latestStart, Math.round(time * comp.frameRate) / comp.frameRate));
    void saveTracks(assignTimelineClip(tracks, layer, target), { layer, time: snappedTime });
  };
  // The engine snaps supplied edges. Omit untouched ones to preserve exact media timing.
  const updateClip = (clip: TimelineClip, target: string, start: number, end: number) =>
    saveTracks(assignTimelineClip(tracks, clip.id, target), {
      layer: clip.id,
      ...(start !== clip.in && { in: start }),
      ...(end !== clip.out && { out: end }),
    });
  return { tracks, labels, clips, addTrack, dropClip, updateClip };
}
