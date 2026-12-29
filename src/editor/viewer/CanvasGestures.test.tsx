import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activateViewerShortcut } from "./lib/viewer-shortcut-actions";
import { dragPacket } from "./drag/test/drag-packet";
import { stubCanvasEnvironment } from "./test/canvas-environment";
import { CanvasHost } from "./test/CanvasHost";
import { viewerLayer } from "./test/fixtures";
import type { CanvasEnvironment } from "./types/canvas-environment";
import type { CanvasHostProps, HostUpdate } from "./types/canvas-host";
import type { Point, ViewerLayer } from "./types/scene";

const { invoke, chrome } = vi.hoisted(() => ({ invoke: vi.fn(), chrome: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke }));
vi.mock("./CanvasToolbar", () => ({ CanvasToolbar: ({ snapping, onSnapping }: { snapping: boolean; onSnapping: () => void }) => { chrome(); return <button aria-pressed={snapping} onClick={onSnapping}>Einrasten</button>; } }));
vi.mock("./CanvasToolMenu", () => ({ CanvasToolMenu: () => { chrome(); return null; } }));
vi.mock("./guides/GuideLines", () => ({ GuideLines: () => { chrome(); return null; } }));

const START: Point = [100, 60];
const pixels = (red: number) => ({ data: new Uint8ClampedArray([red, 0, 0, 255]), width: 1, height: 1 });
const nativeFrame = () => {
  const buffer = new ArrayBuffer(16);
  const header = new DataView(buffer);
  header.setUint32(0, 0x38465245, true); header.setUint32(4, 1, true); header.setUint32(8, 1, true);
  new Uint8Array(buffer, 12).set([77, 0, 0, 255]);
  return buffer;
};

let environment: CanvasEnvironment;
let dragLayers: () => Promise<ArrayBuffer>;

beforeEach(() => {
  environment = stubCanvasEnvironment();
  dragLayers = async () => dragPacket([{ id: 1 }]);
  chrome.mockClear();
  invoke.mockImplementation((command: string) => command === "l8engine_drag_layers" ? dragLayers() : Promise.resolve(nativeFrame()));
});
afterEach(() => vi.unstubAllGlobals());

const settle = () => act(async () => { for (let turn = 0; turn < 10; turn++) await Promise.resolve(); });
const nativeCalls = () => invoke.mock.calls.filter(([command]) => command === "l8engine_live_preview").length;
const shifted = (layer: ViewerLayer, x: number, y: number): ViewerLayer => ({ ...layer,
  position: [layer.position[0] + x, layer.position[1] + y, 0], matrix: [[1, 0, layer.matrix[0][2] + x], [0, 1, layer.matrix[1][2] + y], [0, 0, 1]],
  quad: layer.quad.map(([px, py]) => [px + x, py + y]) as ViewerLayer["quad"] });

function setup(overrides: Partial<CanvasHostProps> = {}, snapping = false) {
  const execute = vi.fn<CanvasHostProps["execute"]>().mockResolvedValue({ success: true });
  const props: CanvasHostProps = { comp: { id: 10, name: "Canvas", width: 320, height: 180, frameRate: 30, duration: 5, guides: [], layers: [] },
    layers: [viewerLayer()], selectedLayers: [1], frame: pixels(1), execute, ...overrides };
  const result = render(<CanvasHost {...props} />);
  if (!snapping) fireEvent.click(screen.getByRole("button", { name: "Einrasten" }));
  const stage = screen.getByRole("region", { name: "Komposition bearbeiten" });
  const viewport = stage.parentElement;
  if (!viewport) throw new Error("Missing canvas viewport");
  const at = ([x, y]: Point, modifiers = {}) => ({ clientX: parseFloat(stage.style.left) + x * parseFloat(stage.style.width) / props.comp.width,
    clientY: parseFloat(stage.style.top) + y * parseFloat(stage.style.height) / props.comp.height, button: 0, pointerId: 1, ...modifiers });
  const down = (point = START, modifiers = {}, target: Element = viewport) => fireEvent.pointerDown(target, at(point, modifiers));
  const move = (point: Point, modifiers = {}) => fireEvent.pointerMove(viewport, at(point, modifiers));
  const up = (point: Point, modifiers = {}) => fireEvent.pointerUp(viewport, at(point, modifiers));
  const handle = (title: string) => {
    const found = viewport.querySelector(`.canvas-handle[aria-label="${title}"]`);
    if (!found) throw new Error(`Missing handle ${title}`);
    return found;
  };
  const corner = () => viewport.querySelector(".canvas-selection polygon")?.getAttribute("points")?.split(" ")[0].split(",").map(Number);
  const dragCanvas = () => {
    const canvas = viewport.querySelector<HTMLCanvasElement>(".drag-canvas");
    if (!canvas) throw new Error("Missing drag canvas");
    return canvas;
  };
  const load = async (point: Point) => { down(); move(point); environment.nextFrame(); await settle(); };
  return { ...result, props, execute, stage, viewport, at, down, move, up, handle, corner, dragCanvas, load };
}

const near = (...values: number[]) => values.map((value) => expect.closeTo(value, 3));
const written = (execute: { mock: { calls: unknown[][] } }) => execute.mock.calls.flatMap(([, params]) =>
  (params as { steps?: { command: string; params: Record<string, unknown> }[] }).steps?.filter((step) => step.command === "prop.set").map(({ params: { layer, path, value } }) => ({ layer, path, value })) ?? []);

it("moves only outline and image while dragging and draws once per animation frame", async () => {
  const { load, move, corner, dragCanvas } = setup();
  await load([104, 60]);
  expect(dragCanvas().hidden).toBe(false);
  const [gl] = environment.contexts;
  const renders = chrome.mock.calls.length;
  gl.draws.length = 0;
  for (let frame = 1; frame <= 20; frame++) {
    for (const step of [0.2, 0.4, 0.6, 0.8, 1]) move([104 + frame - 1 + step, 60 + frame]);
    environment.nextFrame();
    expect(gl.draws).toHaveLength(frame * 2);
    expect(corner()).toEqual(near(60 + 4 + frame, 40 + frame));
  }
  expect(chrome).toHaveBeenCalledTimes(renders);
  expect(nativeCalls()).toBe(0);
});

it("moves only the stage while panning", async () => {
  const { stage, down, move, up, execute, viewport } = setup();
  act(() => { activateViewerShortcut("editor.handTool"); });
  down([100, 60]);
  expect(viewport.getAttribute("data-dragging")).toBe("true");
  const renders = chrome.mock.calls.length;
  const left = parseFloat(stage.style.left);
  const start = { clientX: 300, clientY: 200, pointerId: 1 };
  for (let step = 1; step <= 5; step++) { fireEvent.pointerMove(viewport, { ...start, clientX: 300 + step }); environment.nextFrame(); }
  expect(parseFloat(stage.style.left)).not.toBe(left);
  expect(chrome).toHaveBeenCalledTimes(renders);
  move([120, 60]);
  up([140, 60]);
  expect(viewport.getAttribute("data-dragging")).toBe("false");
  expect(execute).not.toHaveBeenCalled();
});

it("hides the outline while a layer turns in space and commits the tilt", async () => {
  const space = { pivot: [100, 60] as Point, mirrored: false, right: [1, 0, 0] as [number, number, number], down: [0, 1, 0] as [number, number, number], rotationX: 0, rotationY: 0 };
  const { down, move, up, corner, handle, execute } = setup({ layers: [viewerLayer({ space })] });
  expect(corner()).toEqual([60, 40]);
  down(START, {}, handle("In 3D drehen"));
  move([140, 60]);
  environment.nextFrame();
  await settle();
  expect(corner()).toBeUndefined();
  up([140, 60]);
  await settle();
  expect(corner()).toEqual([60, 40]);
  expect(written(execute).map(({ path }) => path)).toContain("transform/rotationY");
});

it("keeps toolbar and hints still while native images replace each other", async () => {
  dragLayers = async () => { throw new Error("Render failed"); };
  const report = vi.spyOn(console, "error").mockImplementation(() => {});
  const { load, move, up, dragCanvas, execute } = setup();
  await load([110, 60]);
  expect(report).toHaveBeenCalledOnce();
  expect(dragCanvas().hidden).toBe(true);
  const renders = chrome.mock.calls.length;
  for (let step = 1; step <= 3; step++) { move([110 + step, 60]); environment.nextFrame(); await settle(); }
  expect(nativeCalls()).toBe(4);
  expect(environment.presented.at(-1)?.image.data[0]).toBe(77);
  expect(chrome).toHaveBeenCalledTimes(renders);
  up([113, 60]);
  await settle();
  expect(written(execute)).toEqual([{ layer: 1, path: "transform/position", value: near(113, 60, 0) }]);
  dragLayers = async () => dragPacket([{ id: 1 }]);
  await load([110, 60]);
  expect(dragCanvas().hidden).toBe(false);
});

it("holds the composed image until the committed frame is painted and never jumps back", async () => {
  let commit: (update: HostUpdate) => void = () => {};
  const execute = vi.fn(() => new Promise<HostUpdate>((resolve) => { commit = resolve; }));
  const { load, up, corner, dragCanvas, handle, viewport } = setup({ execute });
  await load([110, 65]);
  const seen: unknown[] = [];
  const outline = viewport.querySelector(".canvas-selection polygon");
  if (!outline) throw new Error("Missing outline");
  const observer = new MutationObserver(() => seen.push(corner()));
  observer.observe(outline, { attributes: true });
  up([120, 80]);
  expect(execute).toHaveBeenCalledOnce();
  environment.nextFrame();
  await settle();
  expect(corner()).toEqual(near(80, 60));
  expect(dragCanvas().hidden).toBe(false);
  expect(handle("Drehen").hasAttribute("disabled")).toBe(false);
  environment.presented.length = 0;
  await act(async () => { commit({ success: true, frame: pixels(9), layers: [shifted(viewerLayer(), 20, 20)] }); });
  expect(environment.presented.map(({ image, dragCanvasVisible }) => [image.data[0], dragCanvasVisible])).toEqual([[9, true]]);
  expect(dragCanvas().hidden).toBe(true);
  expect(corner()).toEqual(near(80, 60));
  await settle();
  observer.disconnect();
  for (const value of seen) expect(value).toEqual(near(80, 60));
});

it("returns to the untouched state when the engine rejects the edit", async () => {
  const { load, up, corner, dragCanvas } = setup({ execute: vi.fn().mockResolvedValue({ success: false }) });
  await load([110, 65]);
  up([120, 80]);
  await settle();
  expect(corner()).toEqual([60, 40]);
  expect(dragCanvas().hidden).toBe(true);
});

it("waits for a decoded image when the committed frame arrives as a picture", async () => {
  let decoded: () => void = () => {};
  const decode = vi.fn(() => new Promise<void>((resolve) => { decoded = resolve; }));
  Object.defineProperty(HTMLImageElement.prototype, "decode", { configurable: true, value: decode });
  try {
    const { load, up, dragCanvas } = setup({ execute: vi.fn().mockResolvedValue({ success: true, frame: "data:image/png;base64,next" }) });
    await load([110, 65]);
    up([120, 80]);
    await settle();
    expect(decode).toHaveBeenCalledOnce();
    expect(dragCanvas().hidden).toBe(false);
    decoded();
    await settle();
    expect(dragCanvas().hidden).toBe(true);
  } finally { Reflect.deleteProperty(HTMLImageElement.prototype, "decode"); }
});

it("shows the final position when the layers arrive after the release", async () => {
  let arrive: (packet: ArrayBuffer) => void = () => {};
  dragLayers = () => new Promise((resolve) => { arrive = resolve; });
  let commit: (update: HostUpdate) => void = () => {};
  const { load, up, dragCanvas } = setup({ execute: vi.fn(() => new Promise<HostUpdate>((resolve) => { commit = resolve; })) });
  await load([110, 60]);
  up([120, 80]);
  environment.nextFrame();
  await act(async () => { arrive(dragPacket([{ id: 1 }])); });
  expect(dragCanvas().hidden).toBe(false);
  const [x, y] = environment.contexts[0].draws.at(-1)?.uniforms.placement.slice(6, 8) ?? [];
  expect([x, y]).toEqual(near((120 + 400) * 2 / 320 - 1, 1 - (80 + 200) * 2 / 180));
  await act(async () => { commit({ success: true }); });
  expect(dragCanvas().hidden).toBe(true);
});

it("ignores layers that arrive after the edit is already done", async () => {
  let arrive: (packet: ArrayBuffer) => void = () => {};
  dragLayers = () => new Promise((resolve) => { arrive = resolve; });
  const { load, up, dragCanvas, execute } = setup();
  await load([110, 60]);
  up([120, 80]);
  await settle();
  await act(async () => { arrive(dragPacket([{ id: 1 }])); });
  expect(execute).toHaveBeenCalledOnce();
  expect(environment.contexts).toHaveLength(0);
  expect(dragCanvas().hidden).toBe(true);
});

it.each([
  ["Escape", ({ stage }: ReturnType<typeof setup>) => fireEvent.keyDown(stage, { key: "Escape" })],
  ["a window switch", () => fireEvent.blur(window)],
  ["a cancelled pointer", ({ viewport }: ReturnType<typeof setup>) => fireEvent.pointerCancel(viewport, { pointerId: 1 })],
  ["lost pointer capture", ({ viewport }: ReturnType<typeof setup>) => fireEvent.lostPointerCapture(viewport, { pointerId: 1 })],
])("undoes the drag on %s and lets the next one through", async (_name, interrupt) => {
  const canvas = setup();
  await canvas.load([120, 80]);
  interrupt(canvas);
  expect(canvas.corner()).toEqual([60, 40]);
  expect(canvas.dragCanvas().hidden).toBe(true);
  canvas.move([150, 90]);
  canvas.up([150, 90]);
  environment.nextFrame();
  await settle();
  expect(canvas.execute).not.toHaveBeenCalled();
  expect(canvas.corner()).toEqual([60, 40]);
  await canvas.load([110, 60]);
  expect(canvas.dragCanvas().hidden).toBe(false);
  canvas.up([115, 60]);
  await settle();
  expect(written(canvas.execute)).toEqual([{ layer: 1, path: "transform/position", value: near(115, 60, 0) }]);
  expect(environment.contexts).toHaveLength(1);
});

it("is not disturbed by a second pointer or by capture that a child element gives up", async () => {
  const { load, move, up, viewport, stage, execute } = setup();
  await load([110, 60]);
  fireEvent.pointerCancel(viewport, { pointerId: 2 });
  fireEvent.lostPointerCapture(viewport, { pointerId: 2 });
  fireEvent.lostPointerCapture(stage, { pointerId: 1 });
  move([300, 170], { pointerId: 2 });
  up([300, 170], { pointerId: 2 });
  expect(execute).not.toHaveBeenCalled();
  up([120, 60]);
  await settle();
  expect(written(execute)).toEqual([{ layer: 1, path: "transform/position", value: near(120, 60, 0) }]);
});

it("ignores a press while the edit is still being saved and continues from the saved position", async () => {
  let commit: (update: HostUpdate) => void = () => {};
  const execute = vi.fn(() => new Promise<HostUpdate>((resolve) => { commit = resolve; }));
  const { load, down, move, up, corner } = setup({ execute });
  await load([110, 60]);
  up([120, 60]);
  down([120, 60]); move([200, 60]); up([200, 60]);
  expect(execute).toHaveBeenCalledOnce();
  await act(async () => { commit({ success: true, layers: [shifted(viewerLayer(), 20, 0)] }); });
  expect(corner()).toEqual(near(80, 40));
  down([120, 60]); move([130, 60]); up([130, 60]);
  expect(execute).toHaveBeenCalledTimes(2);
  expect(written(execute)[1]).toEqual({ layer: 1, path: "transform/position", value: near(130, 60, 0) });
});

it("releases everything when the composition closes in the middle of a drag", async () => {
  const { load, unmount, execute } = setup();
  await load([110, 60]);
  const [gl] = environment.contexts;
  unmount();
  environment.nextFrame();
  await settle();
  expect(gl.live.size).toBe(0);
  expect(gl.context.isContextLost()).toBe(true);
  expect(execute).not.toHaveBeenCalled();
});

it("continues natively after a lost graphics context and composes again on the next drag", async () => {
  const { load, move, up, dragCanvas, execute } = setup();
  await load([110, 60]);
  const lost = dragCanvas();
  act(() => environment.contexts[0].lose());
  expect(dragCanvas().hidden).toBe(true);
  expect(dragCanvas()).not.toBe(lost);
  move([115, 60]);
  environment.nextFrame();
  await settle();
  expect(nativeCalls()).toBeGreaterThan(0);
  up([120, 60]);
  await settle();
  expect(execute).toHaveBeenCalledOnce();
  await load([110, 60]);
  expect(dragCanvas().hidden).toBe(false);
  expect(environment.contexts).toHaveLength(2);
});

it("keeps one context and no textures over many drags", async () => {
  const { load, up, execute } = setup();
  for (let gesture = 0; gesture < 12; gesture++) { await load([110, 60]); up([120, 60]); await settle(); }
  expect(execute).toHaveBeenCalledTimes(12);
  expect(environment.contexts).toHaveLength(1);
  expect(environment.contexts[0].live.size).toBe(1);
});

it("keeps the pointer on the layer when the window is resized while dragging", async () => {
  const { load, move, up, stage, execute } = setup();
  await load([110, 60]);
  const width = parseFloat(stage.style.width);
  environment.resize(1312, 752);
  expect(parseFloat(stage.style.width)).toBeGreaterThan(width);
  move([130, 70]);
  environment.nextFrame();
  up([130, 70]);
  await settle();
  expect(written(execute)).toEqual([{ layer: 1, path: "transform/position", value: near(130, 70, 0) }]);
});

it("requests the layers in device pixels of the visible stage", async () => {
  vi.stubGlobal("devicePixelRatio", 1.5);
  const { load, stage } = setup();
  await load([110, 60]);
  expect(invoke).toHaveBeenCalledWith("l8engine_drag_layers", { params: { comp: 10, layers: [1], maxSide: Math.round(parseFloat(stage.style.width) * 1.5) } });
});

it("does not nudge the outline on a click and commits nothing when a drag returns to its start", async () => {
  const { down, move, up, corner, execute } = setup({ layers: [viewerLayer({ quad: [[118, 40], [198, 40], [198, 80], [118, 80]] })] }, true);
  down([150, 60]);
  move([151, 60]);
  environment.nextFrame();
  expect(corner()).toEqual([118, 40]);
  move([190, 60]);
  environment.nextFrame();
  move([150, 60], { altKey: true });
  environment.nextFrame();
  up([150, 60], { altKey: true });
  await settle();
  expect(execute).not.toHaveBeenCalled();
  expect(corner()).toEqual([118, 40]);
});

it("moves a selected layer along one axis when Shift is already held", async () => {
  const { down, move, up, execute } = setup();
  down(START, { shiftKey: true });
  move([130, 65], { shiftKey: true });
  up([130, 65], { shiftKey: true });
  await settle();
  expect(execute).toHaveBeenCalledOnce();
  expect(written(execute)).toEqual([{ layer: 1, path: "transform/position", value: near(130, 60, 0) }]);
});

it("still removes a selected layer from the selection with a Shift click", async () => {
  const { down, up, execute } = setup();
  down(START, { shiftKey: true });
  up(START, { shiftKey: true });
  await settle();
  expect(execute.mock.calls).toEqual([["layer.select", { comp: 10, layers: [] }]]);
});

it.each([
  ["oben links", [60, 40], [20, 20], [200, 200]],
  ["oben rechts", [140, 40], [180, 20], [200, 200]],
  ["unten rechts", [140, 80], [120, 70], [50, 50]],
  ["unten links", [60, 80], [140, 80], [-60, -60]],
] as const)("scales with the handle %s", async (name, from, to, scale) => {
  const { down, move, up, handle, execute, corner } = setup();
  down([from[0], from[1]], {}, handle(`Skalieren ${name}`));
  move([to[0], to[1]]);
  environment.nextFrame();
  const shown = corner();
  up([to[0], to[1]]);
  await settle();
  expect(execute).toHaveBeenCalledOnce();
  expect(written(execute)).toEqual([{ layer: 1, path: "transform/scale", value: near(...scale, 100) }]);
  expect(shown).toEqual(near(100 - 0.4 * scale[0], 60 - 0.2 * scale[1]));
});

it("keeps an axis whose handle sits on the anchor when Shift frees the axes", async () => {
  const layer = viewerLayer({ matrix: [[1, 0, 60], [0, 1, 40], [0, 0, 1]], position: [60, 40, 0] });
  const { down, move, up, handle, execute } = setup({ layers: [layer] });
  down([62, 81], { shiftKey: true }, handle("Skalieren unten links"));
  move([112, 121], { shiftKey: true });
  up([112, 121], { shiftKey: true });
  await settle();
  expect(written(execute)).toEqual([{ layer: 1, path: "transform/scale", value: near(100, 200, 100) }]);
});

it.each([[{}, 45], [{ shiftKey: true }, 45], [{ shiftKey: true }, 60]])("rotates around the anchor (%o, %i°)", async (modifiers, degrees) => {
  const { down, move, up, handle, execute } = setup();
  const target = (angle: number): Point => [100 + 50 * Math.sin(angle * Math.PI / 180), 60 - 50 * Math.cos(angle * Math.PI / 180)];
  const pointer = target(degrees + ("shiftKey" in modifiers ? 4 : 0));
  down(target(0), {}, handle("Drehen"));
  move(pointer, modifiers);
  up(pointer, modifiers);
  await settle();
  expect(written(execute)).toEqual([{ layer: 1, path: "transform/rotation", value: expect.closeTo(degrees, 3) }]);
});

it("snaps while moving, shows the guide, and lets go with Alt", async () => {
  const { down, move, up, viewport, execute } = setup({}, true);
  down();
  move([158, 60]);
  environment.nextFrame();
  expect(viewport.querySelectorAll(".canvas-snap-guide").length).toBeGreaterThan(0);
  move([158, 63], { altKey: true });
  environment.nextFrame();
  expect(viewport.querySelectorAll(".canvas-snap-guide")).toHaveLength(0);
  up([158, 63], { altKey: true });
  await settle();
  expect(written(execute)).toEqual([{ layer: 1, path: "transform/position", value: near(158, 63, 0) }]);
});

it("moves only the editable layers of a mixed selection and leaves children to their parent", async () => {
  const layers = [viewerLayer(), viewerLayer({ id: 2, parent: 1 }), viewerLayer({ id: 3, editable: false }), viewerLayer({ id: 4, editable: false, locked: true }), viewerLayer({ id: 5 })];
  const { load, up, execute } = setup({ layers, selectedLayers: [1, 2, 3, 4, 5] });
  await load([110, 60]);
  expect(invoke).toHaveBeenCalledWith("l8engine_drag_layers", { params: expect.objectContaining({ layers: [1, 2, 5] }) });
  up([120, 60]);
  await settle();
  expect(execute).toHaveBeenCalledOnce();
  expect(written(execute).map((step) => step.layer)).toEqual([1, 5]);
});

it("only selects a layer that cannot be edited and never touches a locked one", async () => {
  const { down, move, up, execute } = setup({ layers: [viewerLayer({ id: 4, locked: true, editable: false }), viewerLayer({ id: 3, editable: false })], selectedLayers: [] });
  down(); move([140, 90]); environment.nextFrame(); up([140, 90]);
  await settle();
  expect(execute.mock.calls).toEqual([["layer.select", { comp: 10, layers: [3] }]]);
  expect(invoke).not.toHaveBeenCalled();
});

it("moves a layer out of the composition and scales one that lies completely outside", async () => {
  const outside = shifted(viewerLayer(), -400, 0);
  dragLayers = async () => dragPacket([]);
  const { down, move, up, handle, execute } = setup({ layers: [outside] });
  down([-260, 80], {}, handle("Skalieren unten rechts"));
  move([-220, 100]);
  environment.nextFrame();
  await settle();
  expect(nativeCalls()).toBe(1);
  up([-220, 100]);
  await settle();
  expect(written(execute)).toEqual([{ layer: 1, path: "transform/scale", value: near(200, 200, 100) }]);
});

it("drags to a place outside the composition", async () => {
  const { load, up, execute } = setup();
  await load([-300, 60]);
  up([-500, -200]);
  await settle();
  expect(written(execute)).toEqual([{ layer: 1, path: "transform/position", value: near(-500, -200, 0) }]);
});

it("commits the release position even when no move event came before it", async () => {
  const { down, up, execute } = setup();
  down();
  up([125, 60]);
  await settle();
  expect(written(execute)).toEqual([{ layer: 1, path: "transform/position", value: near(125, 60, 0) }]);
});

it("keeps the typed text visible until the saved frame is painted", async () => {
  let commit: (update: HostUpdate) => void = () => {};
  const execute = vi.fn(() => new Promise<HostUpdate>((resolve) => { commit = resolve; }));
  setup({ execute, layers: [viewerLayer({ isText: true, text: "Before" })] });
  fireEvent.click(screen.getByRole("button", { name: "Text bearbeiten" }));
  await settle();
  const renders = chrome.mock.calls.length;
  fireEvent.change(screen.getByRole("textbox", { name: "Text in der Vorschau" }), { target: { value: "After" } });
  await settle();
  expect(chrome).toHaveBeenCalledTimes(renders);
  fireEvent.click(screen.getByRole("button", { name: "Übernehmen" }));
  await settle();
  environment.presented.length = 0;
  await act(async () => { commit({ success: true, frame: pixels(9) }); });
  expect(environment.presented.map(({ image }) => image.data[0])).toEqual([9]);
  expect(screen.queryByRole("textbox", { name: "Text in der Vorschau" })).toBeNull();
});
