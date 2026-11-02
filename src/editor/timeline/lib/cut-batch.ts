import { resolveTimelineTracks } from "../../lib/timeline-tracks";
import type { Snapshot } from "../../types/editor";

export function timelineCutBatch(comp: NonNullable<Snapshot["comp"]>, layer: number, at: number, time: number) {
  const tracks = resolveTimelineTracks(comp.timelineTracks ?? [], comp.layers).map((track) => ({
    ...track,
    layers: track.layers.includes(layer) ? [...track.layers, "$2.0"] : track.layers,
  }));
  return { label: "Clip schneiden", atomic: true, steps: [
    { command: "time.set", params: { comp: comp.id, time: at } },
    { command: "edit.splitLayer", params: { comp: comp.id, layers: [layer] } },
    { command: "time.set", params: { comp: comp.id, time } },
    { command: "comp.setTimelineTracks", params: { comp: comp.id, tracks } },
  ] };
}
