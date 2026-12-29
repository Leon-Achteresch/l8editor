import { useContext, useMemo } from "react";
import { SnapTargetsContext } from "../lib/snap-context";
import { snapOffset } from "../lib/snap-edges";
import type { TimelineProps } from "../types/timeline";
import type { TrackActions } from "../types/track-header";
import type { TimelineClip, TimelineTrack } from "../types/timeline-track";
import { assignTimelineClip, resolveTimelineTracks, timelineClipsByTrack, timelineTrackLabels } from "../lib/timeline-tracks";

export function useTimelineTracks({ comp, execute }: Pick<TimelineProps, "comp" | "execute">) {
  const snapTargets = useContext(SnapTargetsContext);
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
  const position = (id: string) => tracks.findIndex((track) => track.id === id);
  const canMove: TrackActions["canMove"] = (id, by) => {
    const from = position(id);
    return from >= 0 && tracks[from + by]?.kind === tracks[from].kind;
  };
  const trackActions: TrackActions = {
    canMove,
    rename: (id, name) => { void saveTracks(tracks.map((track) => track.id === id ? { ...track, name } : track)); },
    move: (id, by) => {
      if (!canMove(id, by)) return;
      const next = [...tracks];
      const [track] = next.splice(position(id), 1);
      next.splice(position(id) + by, 0, track);
      void saveTracks(next);
    },
    remove: (id) => {
      const track = tracks.find((item) => item.id === id);
      if (!track) return;
      const rest = tracks.filter((item) => item.id !== id);
      if (!track.layers.length) { void saveTracks(rest); return; }
      void execute("engine.batch", { label: "Spur löschen", atomic: true, steps: [
        { command: "edit.clear", params: { comp: comp?.id, layers: track.layers } }, { command: "comp.setTimelineTracks", params: { comp: comp?.id, tracks: rest } },
      ] });
    },
  };
  const dropClip = (layer: number, target: string, dropped: number, tolerance = 0) => {
    const clip = comp?.layers.find((item) => item.id === layer);
    const track = tracks.find((item) => item.id === target);
    if (!comp || !clip || !track || clip.switches?.locked || !Number.isFinite(dropped) || comp.frameRate <= 0) return;
    if ((track.kind === "audio") !== Boolean(clip.audioOnly)) return;
    const length = clip.out - clip.in;
    const latestStart = clip.out > comp.duration ? comp.duration - 1 / comp.frameRate : Math.max(0, comp.duration - length);
    const time = dropped + (tolerance > 0 ? snapOffset([dropped, dropped + length], snapTargets?.([layer]) ?? [], tolerance) ?? 0 : 0);
    const snappedTime = Math.max(0, Math.min(latestStart, Math.round(time * comp.frameRate) / comp.frameRate));
    void saveTracks(assignTimelineClip(tracks, layer, target), { layer, time: snappedTime });
  };
  // The engine snaps supplied edges. Omit untouched ones to preserve exact media timing.
  const updateClip = (clip: TimelineClip, target: string, start: number, end: number) =>
    saveTracks(assignTimelineClip(tracks, clip.id, target), {
      layer: clip.id,
      ...(start !== clip.in && { in: start }),
      ...(end !== clip.out && { out: end }),
      ...(comp && end > Math.max(comp.duration, clip.out) && { extend: true }),
    });
  return { tracks, labels, clips, addTrack, dropClip, updateClip, trackActions };
}
