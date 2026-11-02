import { expect, it } from "vitest";
import { timelineCutBatch } from "./cut-batch";
import type { Snapshot } from "../../types/editor";

it("keeps both halves in the original track while preserving other assignments and the playhead", () => {
  const comp: NonNullable<Snapshot["comp"]> = { id: 1, name: "Main", width: 640, height: 360, frameRate: 30, duration: 10,
    layers: [1, 2].map((id) => ({ id, name: `Clip ${id}`, type: "Footage", in: 0, out: 10, start: 0, stretch: 100 })),
    timelineTracks: [{ id: "video", name: "Video", kind: "video", layers: [1, 2] }, { id: "audio", name: "Audio", kind: "audio", layers: [] }],
  };
  const batch = timelineCutBatch(comp, 1, 5, 3);
  expect(batch.atomic).toBe(true);
  expect(batch.steps[2]).toEqual({ command: "time.set", params: { comp: 1, time: 3 } });
  expect(batch.steps[3]).toEqual({ command: "comp.setTimelineTracks", params: { comp: 1, tracks: [
    { ...comp.timelineTracks?.[0], layers: [1, 2, "$2.0"] }, comp.timelineTracks?.[1],
  ] } });
  expect(comp.timelineTracks?.[0]?.layers).toEqual([1, 2]);
});
