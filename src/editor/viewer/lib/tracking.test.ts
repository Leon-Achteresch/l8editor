import { expect, it } from "vitest";
import { trackingBatch, trackingSources } from "./tracking";
import { viewerLayer } from "../test/fixtures";

it("tracks a chosen video detail and preserves the target's existing offset", () => {
  const source = viewerLayer({ id: 2, matrix: [[2, 0, 20], [0, 2, 10], [0, 0, 1]] });
  const target = viewerLayer({ matrix: [[1, 0, 100], [0, 1, 60], [0, 0, 1]] });
  const batch = trackingBatch(10, 1, 5, { source, target, point: [60, 50] }, 32);
  expect(batch.steps[0]).toEqual({ command: "track.new", params: { comp: 10, layer: 2, target: 1, kind: "transform", position: true, rotation: false, scale: false } });
  expect(batch.steps[1]).toEqual({ command: "track.setPoint", params: { comp: 10, layer: 2, tracker: "$1.tracker", point: 1, time: 1,
    center: [20, 20], featureSize: [32, 32], searchSize: [96, 96], attachOffset: [20, 5] } });
  expect(batch.steps[3]).toEqual({ command: "track.analyze", params: { comp: 10, layer: 2, tracker: "$1.tracker", start: 1, end: 5, direction: "forward", wait: true } });
  expect(batch.steps.at(-2)).toEqual({ command: "time.set", params: { time: 1 } });
  expect(batch.steps.at(-1)).toEqual({ command: "layer.select", params: { comp: 10, layers: [1] } });
});

it("offers visible unlocked footage and precompositions as motion sources", () => {
  const comp = { id: 10, name: "Video", width: 320, height: 180, frameRate: 30, duration: 5,
    layers: ["Text", "Footage", "Composition", "Solid"].map((type, i) => ({ id: i + 1, type, name: type, in: 0, out: 5, start: 0, stretch: 100 })) };
  expect(trackingSources(comp, [1, 2, 3, 4].map((id) => viewerLayer({ id })), 1).map((layer) => layer.id)).toEqual([2, 3]);
  expect(trackingSources(comp, [viewerLayer({ id: 2, locked: true })], 1)).toEqual([]);
});
