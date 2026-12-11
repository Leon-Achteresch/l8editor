import { resolveTimelineTracks } from "./timeline-tracks";
import type { Snapshot } from "../../types/editor";

export function sceneDetectionSplitBatch(comp: NonNullable<Snapshot["comp"]>, layer: number, cuts: number[]) {
  const tracks = resolveTimelineTracks(comp.timelineTracks ?? [], comp.layers).map(track => ({
    ...track,
    layers: track.layers.reduce<(number | string)[]>((layers, id) => {
      if (id === layer) layers.push(...Array.from({ length: cuts.length + 1 }, (_, index) => `$1.layers.${index}`));
      else layers.push(id);
      return layers;
    }, []),
  }));
  return {
    label: "Szenen teilen",
    atomic: true,
    steps: [
      { command: "layer.sceneEditDetection", params: { comp: comp.id, layer, mode: "split", cuts, wait: true } },
      { command: "comp.setTimelineTracks", params: { comp: comp.id, tracks } },
    ],
  };
}
