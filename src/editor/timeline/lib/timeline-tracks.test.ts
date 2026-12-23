import { expect, it } from "vitest";
import { assignTimelineClip, resolveTimelineTracks, timelineClipsByTrack, timelineTrackLabels } from "./timeline-tracks";
import type { TimelineClip } from "../types/timeline-track";

const clip = (id: number, type = "Text", audioOnly = false): TimelineClip => ({
  id, type, audioOnly, name: `Clip ${id}`, in: 0, out: 3, start: 0, stretch: 1,
});
it("retains explicit mixed visual tracks and empty tracks rather than grouping by object type", () => {
  const saved = [
    { id: "v2", name: "Titel und Bild", kind: "video" as const, layers: [1, 2] },
    { id: "v1", name: "Leer", kind: "video" as const, layers: [] },
  ];
  const tracks = resolveTimelineTracks(saved, [clip(1), clip(2, "Footage"), clip(3, "Shape")]);
  expect(tracks.slice(0, 2)).toEqual(saved);
  expect(tracks[2].layers).toEqual([3]);
});
it("keeps audio below visual tracks and assigns each clip to just one track", () => {
  const tracks = resolveTimelineTracks([], [clip(1, "Footage", true), clip(2), clip(3)]);
  expect(timelineTrackLabels(tracks)).toEqual(["V2", "V1", "A1"]);
  const assigned = assignTimelineClip(tracks, 3, tracks[0].id);
  expect(assigned[0].layers).toEqual([2, 3]);
  expect(assigned[1].layers).toEqual([]);
  expect(tracks[1].layers).toEqual([3]);
});

it("draws overlapping clips in composition order and keeps empty tracks", () => {
  const clips = [clip(2), clip(3), clip(1)];
  const tracks = resolveTimelineTracks([
    { id: "main", name: "Main", kind: "video", layers: [1, 2] },
    { id: "empty", name: "Empty", kind: "video", layers: [] },
  ], clips);
  expect(timelineClipsByTrack(tracks, clips)).toEqual([[clips[1]], [clips[0], clips[2]], []]);
});

it("puts a new layer on a track above the clips it covers", () => {
  const saved = [
    { id: "empty", name: "Leer", kind: "video" as const, layers: [] },
    { id: "main", name: "Video", kind: "video" as const, layers: [1, 2] },
    { id: "music", name: "Musik", kind: "audio" as const, layers: [3] },
  ];
  const clips = [clip(5), clip(4), clip(1, "Footage"), clip(2, "Footage"), clip(6), clip(3, "Footage", true)];
  expect(resolveTimelineTracks(saved, clips).map((track) => track.layers)).toEqual([[], [5], [4], [1, 2], [6], [3]]);
});

it("gives a layer its own track even when its old track now holds another clip", () => {
  const tracks = resolveTimelineTracks([{ id: "layer-5", name: "Text", kind: "video", layers: [1] }], [clip(5), clip(1)]);
  expect(tracks.map((track) => [track.id, track.layers])).toEqual([["layer-5+", [5]], ["layer-5", [1]]]);
});
