import { describe, expect, it } from "vitest";
import { applyMatrix, drawBox, hitLayer, inverseMatrix, nearestCorner, pointInQuad, snapMove, transformBatch, transformDraft } from "./geometry";
import { gestureView } from "./gesture-view";
import { canvasGesture, viewerLayer } from "../test/fixtures";

describe("canvas hit testing", () => {
  it("uses rotated outlines, stacking order, selected priority, and Alt cycling", () => {
    const back = viewerLayer();
    const front = viewerLayer({ id: 2, quad: [[100, 20], [160, 60], [100, 100], [40, 60]] });
    expect(pointInQuad([45, 25], front.quad)).toBe(false);
    expect(hitLayer([front, back], [100, 60], [])?.id).toBe(2);
    expect(hitLayer([front, back], [100, 60], [1])?.id).toBe(1);
    expect(hitLayer([front, back], [100, 60], [2], true)?.id).toBe(1);
    expect(hitLayer([front, back], [100, 60], [1], true)?.id).toBe(2);
    expect(hitLayer([front, back], [300, 300], [], true)).toBeUndefined();
  });

  it("skips locked layers and rejects collapsed quads", () => {
    expect(hitLayer([viewerLayer({ id: 2, locked: true }), viewerLayer()], [100, 60], [])?.id).toBe(1);
    expect(pointInQuad([100, 60], [[0, 0], [0, 0], [0, 0], [0, 0]])).toBe(false);
  });
});

describe("canvas transforms", () => {
  it("maps a drag through a rotated, scaled parent without changing depth", () => {
    const layer = viewerLayer({ position: [10, 20, 7], parentMatrix: [[0, -2, 300], [2, 0, 100], [0, 0, 1]] });
    const draft = transformDraft(layer, canvasGesture({ current: [120, 100] }));
    expect(draft.position).toEqual([30, 10, 7]);
    expect(draft.quad[0]).toEqual([80, 80]);
  });

  it("constrains moves to one axis with Shift", () => {
    expect(transformDraft(viewerLayer(), canvasGesture({ shift: true, current: [130, 70] })).position).toEqual([130, 60, 0]);
  });

  it("scales and flips about the actual anchor and keeps the aspect ratio unless Shift frees it", () => {
    const gesture = canvasGesture({ mode: "scale", start: [140, 80], current: [180, 80] });
    expect(transformDraft(viewerLayer(), { ...gesture, shift: true }).scale).toEqual([200, 100, 100]);
    const draft = transformDraft(viewerLayer(), gesture);
    expect(draft.scale[0]).toBeCloseTo(draft.scale[1]);
    expect(transformDraft(viewerLayer(), { ...gesture, current: [60, 40] }).scale).toEqual([-100, -100, 100]);
  });

  it("rotates about an offset anchor and snaps to 15 degrees", () => {
    const layer = viewerLayer({ anchor: [5, 10, 0], matrix: [[1, 0, 95], [0, 1, 50], [0, 0, 1]] });
    const draft = transformDraft(layer, canvasGesture({ mode: "rotate", start: [140, 60], current: [100, 100] }));
    expect(draft.rotation).toBeCloseTo(90);
    expect(applyMatrix(draft.matrix, [5, 10])).toEqual([100, 60]);
    expect(transformDraft(layer, canvasGesture({ mode: "rotate", start: [140, 60], current: [140, 70], shift: true })).rotation).toBe(15);
  });

  it("writes separated position channels at composition time as one atomic operation", () => {
    const layer = viewerLayer({ separated: true });
    const batch = transformBatch(10, 2.5, [transformDraft(layer, canvasGesture())], "move", [1]);
    expect(batch.steps).toEqual([
      { command: "layer.select", params: { comp: 10, layers: [1] } },
      { command: "prop.set", params: { comp: 10, layer: 1, time: 2.5, timeBase: "comp", path: "transform/positionX", value: 120 } },
      { command: "prop.set", params: { comp: 10, layer: 1, time: 2.5, timeBase: "comp", path: "transform/positionY", value: 80 } },
    ]);
  });

  it("does not move a selected child a second time when its parent moves", () => {
    const parent = viewerLayer({ id: 2 });
    const child = viewerLayer({ parent: 2 });
    const batch = transformBatch(1, 0, [parent, child].map((layer) => transformDraft(layer, canvasGesture())), "move", [2, 1]);
    expect(batch.steps.filter((step) => step.command === "prop.set")).toHaveLength(1);
    expect(batch.steps[1].params.layer).toBe(2);
  });

  it("does not move a selected grandchild twice when the layer between them is not selected", () => {
    const top = viewerLayer({ id: 3 }), grandchild = viewerLayer({ id: 1, parent: 2 });
    const drafts = [top, grandchild].map((layer) => transformDraft(layer, canvasGesture()));
    const batch = transformBatch(1, 0, drafts, "move", [3, 1], [{ id: 3 }, { id: 2, parent: 3 }, { id: 1, parent: 2 }]);
    expect(batch.steps.slice(1).map((step) => step.params.layer)).toEqual([3]);
  });
});

it("does not snap a layer to its own children, which move along", () => {
  const child = viewerLayer({ id: 2, parent: 1, quad: [[73, 20], [90, 20], [90, 25], [73, 25]] });
  const gesture = canvasGesture({ current: [110, 60] });
  expect(snapMove(gesture, [viewerLayer(), child], 320, 180, 6).delta).toEqual([10, 0]);
  expect(snapMove(gesture, [viewerLayer(), { ...child, parent: null }], 320, 180, 6).delta).toEqual([13, 0]);
});

it("does not snap a layer to a grandchild whose parent is hidden", () => {
  const grandchild = viewerLayer({ id: 3, parent: 2, quad: [[73, 20], [90, 20], [90, 25], [73, 25]] });
  const gesture = canvasGesture({ current: [110, 60] });
  const comp = { id: 1, width: 320, height: 180, layers: [{ id: 1 }, { id: 2, parent: 1 }, { id: 3, parent: 2 }] };
  const drag = (layers: typeof comp.layers) => gestureView({ ...gesture, dragged: true }, { comp: { ...comp, layers }, layers: [viewerLayer(), grandchild], time: 0, scale: 1, snapping: true });
  expect(drag(comp.layers).guides).toEqual({});
  expect(drag([{ id: 1 }, { id: 2 }, { id: 3, parent: 2 }]).guides).toEqual({ x: 73 });
});

it("finds the corner a scale handle belongs to", () => {
  expect(nearestCorner(viewerLayer().quad, [137, 83])).toEqual([140, 80]);
  expect(nearestCorner(viewerLayer().quad, [57, 41])).toEqual([60, 40]);
});

it("snaps edges and centres in composition pixels using the screen tolerance", () => {
  const gesture = canvasGesture({ current: [158, 60] });
  const snapped = snapMove(gesture, [], 320, 180, 6);
  expect(snapped.delta).toEqual([60, 0]);
  expect(snapped.guides.x).toBe(160);
  expect(snapMove(gesture, [], 320, 180, .5).delta).toEqual([58, 0]);
});

it("draws in any direction and keeps a square with Shift", () => {
  expect(drawBox([100, 100], [40, 60], false)).toEqual([40, 60, 60, 40]);
  expect(drawBox([100, 100], [40, 60], true)).toEqual([40, 40, 60, 60]);
});

it("inverts projected matrices and refuses singular transforms", () => {
  const matrix = viewerLayer().matrix;
  const inverse = inverseMatrix(matrix);
  expect(inverse).not.toBeNull();
  if (inverse) expect(applyMatrix(inverse, applyMatrix(matrix, [10, 20]))).toEqual([10, 20]);
  expect(inverseMatrix([[0, 0, 0], [0, 0, 0], [0, 0, 1]])).toBeNull();
});
