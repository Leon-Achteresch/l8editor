import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { IDENTITY } from "../../lib/geometry";
import { dragPacket } from "../test/drag-packet";
import { fakeWebGl } from "../test/fake-webgl";
import type { FakeWebGl } from "../types/fake-webgl";
import { useDragLayers } from "./use-drag-layers";

const { invoke, isTauri } = vi.hoisted(() => ({ invoke: vi.fn(), isTauri: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri, invoke }));

const comp = { id: 10, width: 320, height: 180 };
const placements = [{ id: 1, matrix: IDENTITY }];
let gl: FakeWebGl;

beforeEach(() => {
  isTauri.mockReturnValue(true);
  invoke.mockResolvedValue(dragPacket([{ id: 1 }]));
});

function mountCanvas() {
  const canvas = document.createElement("canvas");
  gl = fakeWebGl(canvas);
  vi.spyOn(canvas, "getContext").mockReturnValue(gl.context);
  return canvas;
}

function setup() {
  const { result, unmount } = renderHook(() => useDragLayers(comp));
  result.current.surface.canvasRef.current = mountCanvas();
  const onUnavailable = vi.fn();
  const begin = (side = 640) => act(() => result.current.begin({ layers: placements, side, onUnavailable }));
  return { result, unmount, onUnavailable, begin, visible: () => result.current.surface.visible.get() };
}

it("shows nothing before a position is known, then draws every position", async () => {
  const { result, begin, visible } = setup();
  await begin();
  expect(visible()).toBe(false);
  expect(result.current.move(placements)).toBe(true);
  expect(visible()).toBe(true);
  expect(gl.draws).toHaveLength(2);
});

it("draws the latest position as soon as the layers arrive", async () => {
  let arrive: (packet: ArrayBuffer) => void = () => {};
  invoke.mockImplementation(() => new Promise((resolve) => { arrive = resolve; }));
  const { result, visible, onUnavailable } = setup();
  act(() => { void result.current.begin({ layers: placements, side: 640, onUnavailable }); });
  expect(result.current.move([{ id: 1, matrix: [[1, 0, 5], [0, 1, 5], [0, 0, 1]] }])).toBe(true);
  expect(result.current.move(placements)).toBe(true);
  expect(visible()).toBe(false);
  await act(async () => { arrive(dragPacket([{ id: 1 }])); });
  expect(visible()).toBe(true);
  expect(gl.draws).toHaveLength(2);
});

it.each([[0, 1], [913.4, 913], [5000, 1920]])("asks for %d pixels as %d", async (side, expected) => {
  const { begin } = setup();
  await begin(side);
  expect(invoke).toHaveBeenCalledWith("l8engine_drag_layers", { params: { comp: 10, layers: [1], maxSide: expected } });
});

it("hands over to native rendering when the engine cannot separate the layers", async () => {
  invoke.mockResolvedValue(dragPacket([]));
  const { result, begin, onUnavailable, visible } = setup();
  await begin();
  expect(onUnavailable).toHaveBeenCalledOnce();
  expect(result.current.move(placements)).toBe(false);
  expect(visible()).toBe(false);
});

it.each([
  ["the command fails", () => invoke.mockRejectedValueOnce(new Error("Render failed"))],
  ["the packet is broken", () => invoke.mockResolvedValueOnce(new ArrayBuffer(3))],
])("reports when %s and recovers on the next drag", async (_name, breakOnce) => {
  const report = vi.spyOn(console, "error").mockImplementation(() => {});
  breakOnce();
  const { result, begin, onUnavailable, visible } = setup();
  await begin();
  expect(report).toHaveBeenCalledOnce();
  expect(onUnavailable).toHaveBeenCalledOnce();
  await begin();
  expect(result.current.move(placements)).toBe(true);
  expect(visible()).toBe(true);
  expect(onUnavailable).toHaveBeenCalledOnce();
});

it("ignores layers and errors of a drag that is already over", async () => {
  const report = vi.spyOn(console, "error").mockImplementation(() => {});
  const settle: { resolve: (packet: ArrayBuffer) => void; reject: (cause: Error) => void }[] = [];
  invoke.mockImplementation(() => new Promise((resolve, reject) => { settle.push({ resolve, reject }); }));
  const { result, visible, onUnavailable } = setup();
  const begin = () => act(() => { void result.current.begin({ layers: placements, side: 640, onUnavailable }); });
  begin(); begin(); begin();
  result.current.move(placements);
  await act(async () => { settle[0].resolve(dragPacket([{ id: 1 }])); settle[1].reject(new Error("Late")); });
  expect(visible()).toBe(false);
  await act(async () => { settle[2].resolve(dragPacket([{ id: 1 }])); });
  expect(visible()).toBe(true);
  expect([gl.created.program, gl.created.texture]).toEqual([1, 2]);
  expect([onUnavailable, report].map((spy) => spy.mock.calls.length)).toEqual([0, 0]);
});

it("reuses program and context over many drags and frees everything when it goes away", async () => {
  const { result, unmount, begin } = setup();
  for (let drag = 0; drag < 30; drag++) {
    await begin();
    result.current.move(placements);
    act(() => result.current.clear());
    expect(gl.live.size).toBe(1);
  }
  expect(gl.created).toEqual({ program: 1, shader: 2, texture: 60 });
  await begin();
  unmount();
  expect(gl.live.size).toBe(0);
  expect(gl.context.isContextLost()).toBe(true);
});

it("replaces the canvas after a lost context and composes on the new one", async () => {
  const { result, begin, onUnavailable, visible } = setup();
  await begin();
  result.current.move(placements);
  const key = result.current.surface.canvasKey;
  act(() => gl.lose());
  expect(visible()).toBe(false);
  expect(onUnavailable).toHaveBeenCalledOnce();
  expect(result.current.move(placements)).toBe(false);
  expect(result.current.surface.canvasKey).toBe(key + 1);
  result.current.surface.canvasRef.current = mountCanvas();
  await begin();
  expect(result.current.move(placements)).toBe(true);
  expect(visible()).toBe(true);
});

it("stays with native rendering where WebGL is missing", async () => {
  const { result, begin, onUnavailable } = setup();
  const canvas = document.createElement("canvas");
  vi.spyOn(canvas, "getContext").mockReturnValue(null);
  result.current.surface.canvasRef.current = canvas;
  await begin();
  expect(onUnavailable).toHaveBeenCalledOnce();
  expect(result.current.move(placements)).toBe(false);
});

it("does not call the engine outside the desktop app", async () => {
  isTauri.mockReturnValue(false);
  const { result, begin } = setup();
  await begin();
  expect(invoke).not.toHaveBeenCalled();
  expect(result.current.move(placements)).toBe(false);
});
