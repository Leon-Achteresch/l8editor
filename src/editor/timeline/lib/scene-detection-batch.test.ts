import { expect, it } from "vitest";
import type { Snapshot } from "../../types/editor";
import { sceneDetectionSplitBatch } from "./scene-detection-batch";

it("keeps split scene layers on their original track in one atomic batch", () => {
  const comp: NonNullable<Snapshot["comp"]> = {
    id: 2, name: "Main", width: 64, height: 36, frameRate: 25, duration: 10,
    layers: [
      { id: 7, name: "Interview", type: "Footage", in: 0, out: 10, start: 0, stretch: 100 },
      { id: 9, name: "Title", type: "Text", in: 0, out: 5, start: 0, stretch: 100 },
    ],
    timelineTracks: [{ id: "v1", name: "Video 1", kind: "video", layers: [7, 9] }],
  };

  expect(sceneDetectionSplitBatch(comp, 7, [2.4, 5.2])).toEqual({
    label: "Szenen teilen", atomic: true,
    steps: [
      { command: "layer.sceneEditDetection", params: { comp: 2, layer: 7, mode: "split", cuts: [2.4, 5.2], wait: true } },
      { command: "comp.setTimelineTracks", params: { comp: 2, tracks: [{ id: "v1", name: "Video 1", kind: "video", layers: ["$1.layers.0", "$1.layers.1", "$1.layers.2", 9] }] } },
    ],
  });
});
