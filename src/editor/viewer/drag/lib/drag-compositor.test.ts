import { beforeEach, expect, it, vi } from "vitest";
import { IDENTITY } from "../../lib/geometry";
import type { Matrix } from "../../types/scene";
import { dragPacket } from "../test/drag-packet";
import { fakeWebGl } from "../test/fake-webgl";
import type { DragPacketLayer, FakeWebGl } from "../types/fake-webgl";
import { createDragCompositor } from "./drag-compositor";
import { parseDragScene } from "./drag-packet";

const comp = { width: 320, height: 180 };
const placement = { id: 7, matrix: IDENTITY };
let canvas: HTMLCanvasElement;
let gl: FakeWebGl;

beforeEach(() => {
  canvas = document.createElement("canvas");
  gl = fakeWebGl(canvas);
  vi.spyOn(canvas, "getContext").mockReturnValue(gl.context);
});

function scene(layers: DragPacketLayer[], options?: Parameters<typeof dragPacket>[1]) {
  const parsed = parseDragScene(dragPacket(layers, options));
  if (!parsed) throw new Error("Missing scene");
  return parsed;
}

it("draws background, layers with their opacity, then the foreground", () => {
  const compositor = createDragCompositor(canvas, vi.fn());
  expect(compositor?.load(scene([{ id: 7, opacity: 0.5 }, { id: 8 }], { above: true }), comp, [])).toBe(true);
  compositor?.draw([placement]);
  expect(gl.draws.map((draw) => draw.uniforms.opacity)).toEqual([[1], [0.5], [1]]);
  expect(new Set(gl.draws.map((draw) => draw.texture)).size).toBe(3);
  expect([canvas.width, canvas.height]).toEqual([32, 18]);
});

it("moves a motion-blurred image by what changed since the start of the gesture", () => {
  const compositor = createDragCompositor(canvas, vi.fn());
  const start: Matrix = [[0, -2, 60], [2, 0, 10], [0, 0, 1]], moved: Matrix = [[0, -2, 76], [2, 0, 1], [0, 0, 1]];
  const placementOf = (placed: boolean, matrix: Matrix) => {
    compositor?.load(scene([{ id: 7, placed }]), comp, [{ id: 7, matrix: start }]);
    compositor?.draw([{ id: 7, matrix }]);
    return gl.draws.at(-1)?.uniforms.placement;
  };
  expect(placementOf(true, start)).toEqual(placementOf(false, IDENTITY));
  expect(placementOf(true, moved)).toEqual(placementOf(false, [[1, 0, 16], [0, 1, -9], [0, 0, 1]]));
  expect(compositor?.load(scene([{ id: 7, placed: true }]), comp, [{ id: 7, matrix: [[0, 0, 5], [0, 0, 5], [0, 0, 1]] }])).toBe(false);
});

it("reuses one program and releases every texture over many gestures", () => {
  const compositor = createDragCompositor(canvas, vi.fn());
  for (let gesture = 0; gesture < 50; gesture++) {
    expect(compositor?.load(scene([{ id: 7 }], { above: true }), comp, [])).toBe(true);
    compositor?.draw([placement]);
    compositor?.unload();
    expect(gl.live.size).toBe(1);
  }
  expect(gl.created).toEqual({ program: 1, shader: 2, texture: 150 });
  compositor?.dispose();
  expect(gl.live.size).toBe(0);
});

it("frees the previous scene when a new one is loaded without an unload", () => {
  const compositor = createDragCompositor(canvas, vi.fn());
  compositor?.load(scene([{ id: 7 }]), comp, []);
  compositor?.load(scene([{ id: 7 }]), comp, []);
  expect([...gl.live].filter((item) => "kind" in item && item.kind === "texture")).toHaveLength(2);
});

it("refuses layers beyond the texture limit without keeping anything", () => {
  gl = fakeWebGl(canvas, 16);
  vi.spyOn(canvas, "getContext").mockReturnValue(gl.context);
  const compositor = createDragCompositor(canvas, vi.fn());
  expect(compositor?.load(scene([{ id: 7, width: 17, height: 1 }], { width: 16, height: 9 }), comp, [])).toBe(false);
  expect(gl.live.size).toBe(1);
  compositor?.draw([placement]);
  expect(gl.draws).toHaveLength(0);
});

it("skips a layer scaled to nothing instead of drawing an endless quad", () => {
  const compositor = createDragCompositor(canvas, vi.fn());
  compositor?.load(scene([{ id: 7 }]), comp, []);
  compositor?.draw([{ id: 7, matrix: [[0, 0, 100], [0, 0, 60], [0, 0, 1]] }]);
  expect(gl.draws).toHaveLength(1);
});

it("reports a lost context but not the one it gives up itself", () => {
  const lost = vi.fn();
  createDragCompositor(canvas, lost);
  gl.lose();
  expect(lost).toHaveBeenCalledOnce();
  expect(createDragCompositor(canvas, lost)).toBeNull();
  const other = document.createElement("canvas");
  const second = fakeWebGl(other);
  vi.spyOn(other, "getContext").mockReturnValue(second.context);
  createDragCompositor(other, lost)?.dispose();
  expect(second.context.isContextLost()).toBe(true);
  expect(lost).toHaveBeenCalledOnce();
});
