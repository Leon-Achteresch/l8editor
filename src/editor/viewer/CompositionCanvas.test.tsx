import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activateViewerShortcut } from "./lib/viewer-shortcut-actions";
import { act } from "@testing-library/react";
import { CompositionCanvas } from "./CompositionCanvas";
import { viewerLayer } from "./test/fixtures";
import type { CompositionCanvasProps } from "./types/canvas";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke }));

beforeEach(() => {
  const packet = new ArrayBuffer(12 + 2 * 4);
  const header = new DataView(packet);
  header.setUint32(0, 0x38465245, true); header.setUint32(4, 2, true); header.setUint32(8, 1, true);
  invoke.mockResolvedValue(packet);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ({ putImageData: vi.fn() } as unknown as CanvasRenderingContext2D));
  vi.stubGlobal("ImageData", class {
    constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
  });
  vi.stubGlobal("PointerEvent", class extends MouseEvent {
    readonly pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerId = init.pointerId ?? 1; }
  });
});
afterEach(() => vi.unstubAllGlobals());

function setup(overrides: Partial<CompositionCanvasProps> = {}) {
  const execute = vi.fn().mockResolvedValue(true);
  const props: CompositionCanvasProps = { comp: { id: 10, name: "Canvas", width: 320, height: 180, frameRate: 30, duration: 5,
    layers: [{ id: 1, name: "Shape", type: "Shape", in: 0, out: 5, start: 0, stretch: 100 }] },
    frame: "data:image/png;base64,frame", layers: [viewerLayer()], selectedLayers: [], time: 2.5, busy: false, execute, ...overrides };
  const result = render(<CompositionCanvas {...props} />);
  const stage = screen.getByRole("region", { name: "Komposition bearbeiten" });
  const viewport = stage.parentElement;
  if (!viewport) throw new Error("Missing canvas viewport");
  const point = (x: number, y: number) => ({ clientX: parseFloat(stage.style.left) + x * parseFloat(stage.style.width) / 320,
    clientY: parseFloat(stage.style.top) + y * parseFloat(stage.style.height) / 180, button: 0, pointerId: 1 });
  const drag = (from: [number, number], to: [number, number], modifiers = {}) => {
    fireEvent.pointerDown(viewport, { ...point(...from), ...modifiers });
    fireEvent.pointerMove(viewport, { ...point(...to), ...modifiers });
    fireEvent.pointerUp(viewport, { ...point(...to), ...modifiers });
  };
  return { ...result, props, execute, stage, viewport, point, drag };
}

it("shows current composition guides without mutating or retaining previous comp lines", () => {
  const { props, container, rerender, execute } = setup();
  const comp = { ...props.comp, guides: [{ vertical: true, position: 25, percent: true }, { vertical: false, position: 40, percent: false }] };
  rerender(<CompositionCanvas {...props} comp={comp} />);
  expect(container.querySelectorAll(".canvas-profile-guides line")).toHaveLength(2);
  expect(container.querySelector(".canvas-profile-guides line")?.getAttribute("x1")).toBe("80");
  rerender(<CompositionCanvas {...props} comp={{ ...props.comp, id: 11, guides: [] }} />);
  expect(container.querySelector(".canvas-profile-guides line")).toBeNull();
  expect(execute).not.toHaveBeenCalled();
});

async function chooseTool(name: string) {
  await userEvent.click(screen.getByRole("button", { name: "Werkzeuge" }));
  await userEvent.click(screen.getByRole("menuitemradio", { name }));
}

it("keeps the selection aligned when the committed engine snapshot arrives during a drag", async () => {
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const { point, viewport, props, rerender } = setup({ selectedLayers: [1], execute });
  fireEvent.click(screen.getByRole("button", { name: "Einrasten" }));
  fireEvent.pointerDown(viewport, point(100, 60));
  fireEvent.pointerMove(viewport, point(120, 80));
  fireEvent.pointerUp(viewport, point(120, 80));
  const moved = viewerLayer({ quad: [[80, 60], [160, 60], [160, 100], [80, 100]], matrix: [[1, 0, 120], [0, 1, 80], [0, 0, 1]], position: [120, 80, 0] });
  rerender(<CompositionCanvas {...props} busy layers={[moved]} />);
  finish(true);
  await waitFor(() => expect(viewport.querySelector(".canvas-selection polygon")?.getAttribute("points")).toBe("80,60 160,60 160,100 80,100"));
});

it("selects a visible layer by clicking the rendered composition", async () => {
  const { drag, execute } = setup();
  drag([100, 60], [100, 60]);
  await waitFor(() => expect(execute).toHaveBeenCalledWith("layer.select", { comp: 10, layers: [1] }));
});

it("previews dragging then commits one undoable edit at the current composition time", async () => {
  const { point, viewport, execute } = setup({ selectedLayers: [1] });
  fireEvent.click(screen.getByRole("button", { name: "Einrasten" }));
  fireEvent.pointerDown(viewport, point(100, 60));
  fireEvent.pointerMove(viewport, point(120, 80));
  expect(execute).not.toHaveBeenCalled();
  const corner = () => viewport.querySelector(".canvas-selection polygon")?.getAttribute("points")?.split(" ")[0].split(",").map(Number);
  await waitFor(() => expect(corner()).toEqual([expect.closeTo(80), expect.closeTo(60)]));
  await waitFor(() => expect(screen.getByRole("img").getAttribute("width")).toBe("2"));
  fireEvent.pointerUp(viewport, point(120, 80));
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
  expect(execute).toHaveBeenCalledWith("engine.batch", expect.objectContaining({ steps: [
    { command: "layer.select", params: { comp: 10, layers: [1] } },
    { command: "prop.set", params: { comp: 10, layer: 1, path: "transform/position", value: [expect.closeTo(120), expect.closeTo(80), 0], time: 2.5, timeBase: "comp" } },
  ] }));
});

it("cancels a drag with Escape without altering the engine", () => {
  const { point, viewport, stage, execute } = setup({ selectedLayers: [1] });
  fireEvent.pointerDown(viewport, point(100, 60));
  fireEvent.pointerMove(viewport, point(120, 80));
  fireEvent.keyDown(stage, { key: "Escape" });
  fireEvent.pointerUp(viewport, point(120, 80));
  expect(execute).not.toHaveBeenCalled();
});

it.each([[false, 160], [true, 158]])("temporarily bypasses snapping with Alt (%s)", async (altKey, expectedX) => {
  const { drag, execute } = setup({ selectedLayers: [1] });
  drag([100, 60], [158, 60], { altKey });
  await waitFor(() => expect(execute).toHaveBeenCalledWith("engine.batch", expect.objectContaining({ steps: expect.arrayContaining([
    expect.objectContaining({ command: "prop.set", params: expect.objectContaining({ path: "transform/position", value: [expect.closeTo(expectedX), expect.closeTo(60), 0] }) }),
  ]) })));
});

it("scales with a corner handle and preserves the aspect ratio with Shift", async () => {
  const { point, viewport, execute } = setup({ selectedLayers: [1] });
  const handle = viewport.querySelector('.canvas-handle[aria-label="Skalieren unten rechts"]');
  if (!handle) throw new Error("Missing scale handle");
  fireEvent.pointerDown(handle, { ...point(140, 80), shiftKey: true });
  fireEvent.pointerMove(viewport, { ...point(180, 100), shiftKey: true });
  fireEvent.pointerUp(viewport, { ...point(180, 100), shiftKey: true });
  await waitFor(() => expect(execute).toHaveBeenCalledWith("engine.batch", expect.objectContaining({ label: "Scale Layer", steps: expect.arrayContaining([
    expect.objectContaining({ command: "prop.set", params: expect.objectContaining({ path: "transform/scale", value: [200, 200, 100] }) }),
  ]) })));
});

it("creates a new coloured rectangle from a backwards Shift drag", async () => {
  const { drag, execute } = setup();
  await chooseTool("Rechteck");
  drag([150, 100], [90, 60], { shiftKey: true });
  await waitFor(() => expect(execute).toHaveBeenCalledWith("layer.newShape", { comp: 10, kind: "rect", name: "Rechteck", size: [60, 60], position: [expect.closeTo(120), expect.closeTo(70)], fill: "#7065ee" }));
});

it("ignores clicks, thin drags, and pointer cancellation in a shape tool", async () => {
  const { drag, execute, viewport, point } = setup();
  await chooseTool("Ellipse");
  drag([100, 60], [100, 60]);
  drag([100, 60], [180, 60]);
  fireEvent.pointerDown(viewport, point(100, 60));
  fireEvent.pointerMove(viewport, point(150, 100));
  fireEvent.pointerCancel(viewport, point(150, 100));
  fireEvent.pointerUp(viewport, point(150, 100));
  expect(execute).not.toHaveBeenCalled();
});

it("edits text from the canvas without letting text keystrokes reach editor shortcuts", async () => {
  const { execute } = setup({ selectedLayers: [1], layers: [viewerLayer({ isText: true, text: "Before" })] });
  fireEvent.click(screen.getByRole("button", { name: "Text bearbeiten" }));
  const textarea = screen.getByRole("textbox", { name: "Text in der Vorschau" });
  fireEvent.change(textarea, { target: { value: "After" } });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("l8engine_live_preview", { params: expect.objectContaining({ batch: { label: "Edit Text", steps: [
    { command: "layer.setText", params: { comp: 10, layer: 1, text: "After" } },
  ] } }) }));
  fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });
  await waitFor(() => expect(execute).toHaveBeenCalledWith("layer.setText", { comp: 10, layer: 1, text: "After" }));
  await waitFor(() => expect(screen.queryByRole("textbox", { name: "Text in der Vorschau" })).toBeNull());
});

it("lets any editable layer follow a clicked video detail through an atomic tracking workflow", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const { drag } = setup({ execute, selectedLayers: [1], layers: [viewerLayer({ isText: true, text: "Follow" }), viewerLayer({ id: 2 })],
    comp: { id: 10, name: "Video", width: 320, height: 180, frameRate: 30, duration: 5, layers: [
      { id: 1, name: "Follow", type: "Text", in: 0, out: 5, start: 0, stretch: 100 },
      { id: 2, name: "Clip", type: "Footage", in: 0, out: 5, start: 0, stretch: 100 },
    ] } });
  await chooseTool("Bewegung verfolgen");
  drag([100, 60], [100, 60]);
  expect(screen.getByRole("form", { name: "Bewegung verfolgen" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Bewegung übernehmen" }));
  await waitFor(() => expect(execute).toHaveBeenCalledWith("engine.batch", expect.objectContaining({ label: "Follow Motion", steps: expect.arrayContaining([
    expect.objectContaining({ command: "track.new", params: expect.objectContaining({ layer: 2, target: 1 }) }),
    expect.objectContaining({ command: "track.analyze", params: expect.objectContaining({ start: 2.5, wait: true }) }),
    expect.objectContaining({ command: "track.apply" }),
  ]) })));
});

it("keeps failed text edits open for correction", async () => {
  const execute = vi.fn().mockResolvedValue(false);
  setup({ execute, selectedLayers: [1], layers: [viewerLayer({ isText: true, text: "Before" })] });
  fireEvent.click(screen.getByRole("button", { name: "Text bearbeiten" }));
  fireEvent.click(screen.getByRole("button", { name: "Übernehmen" }));
  await waitFor(() => expect(execute).toHaveBeenCalledOnce());
  expect(screen.getByRole("textbox", { name: "Text in der Vorschau" })).toBeTruthy();
});

it("moves a selected layer by one or ten pixels from the keyboard", async () => {
  const { stage, execute } = setup({ selectedLayers: [1] });
  fireEvent.keyDown(stage, { key: "ArrowRight", shiftKey: true });
  await waitFor(() => expect(execute).toHaveBeenCalledWith("engine.batch", expect.objectContaining({ steps: expect.arrayContaining([
    expect.objectContaining({ params: expect.objectContaining({ path: "transform/position", value: [110, 60, 0] }) }),
  ]) })));
});

it("pans and zooms the view without changing the project", async () => {
  const { stage, drag, execute } = setup();
  const width = parseFloat(stage.style.width);
  fireEvent.click(screen.getByRole("button", { name: "Vergrößern" }));
  expect(parseFloat(stage.style.width)).toBeGreaterThan(width);
  fireEvent.click(screen.getByRole("button", { name: "Verkleinern" }));
  expect(parseFloat(stage.style.width)).toBe(width);
  fireEvent.click(screen.getByRole("button", { name: "Vergrößern" }));
  await chooseTool("Hand");
  const left = parseFloat(stage.style.left);
  drag([100, 60], [130, 90]);
  expect(parseFloat(stage.style.left)).toBeGreaterThan(left);
  fireEvent.click(screen.getByRole("button", { name: "Einpassen" }));
  expect(parseFloat(stage.style.width)).toBe(width);
  expect(execute).not.toHaveBeenCalled();
});

it("keeps view settings available with the tool menu closed", async () => {
  const { stage, drag, execute } = setup();
  expect(screen.queryByRole("menu")).toBeNull();
  expect(screen.getByRole("toolbar", { name: "Vorschau-Einstellungen" })).toBeTruthy();
  const color = screen.getByLabelText("Füllfarbe für neue Elemente");
  fireEvent.change(color, { target: { value: "#ff0000" } });
  const snapping = screen.getByRole("button", { name: "Einrasten" });
  expect(snapping.getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(snapping);
  expect(snapping.getAttribute("aria-pressed")).toBe("false");
  const grid = screen.getByRole("button", { name: "Raster" });
  fireEvent.click(grid);
  expect(grid.getAttribute("aria-pressed")).toBe("true");
  expect(stage.querySelector(".canvas-grid")).toBeTruthy();
  expect(screen.getByLabelText("Vergrößerung").textContent).toContain("%");
  expect(screen.getByRole("button", { name: "Verkleinern" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Vergrößern" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Einpassen" })).toBeTruthy();
  await chooseTool("Rechteck");
  expect(document.activeElement).toBe(stage);
  drag([50, 50], [100, 100]);
  await waitFor(() => expect(execute).toHaveBeenCalledWith("layer.newShape", expect.objectContaining({ fill: "#ff0000" })));
});

it("switches tools and toggles the grid through shortcuts with the tool menu closed", () => {
  const { viewport } = setup();
  expect(screen.queryByRole("menu")).toBeNull();
  act(() => { expect(activateViewerShortcut("editor.textTool")).toBe(true); });
  expect(viewport.getAttribute("data-tool")).toBe("text");
  act(() => { activateViewerShortcut("editor.shapeTool"); });
  expect(viewport.getAttribute("data-tool")).toBe("rect");
  act(() => { activateViewerShortcut("editor.shapeTool"); });
  expect(viewport.getAttribute("data-tool")).toBe("ellipse");
  act(() => { activateViewerShortcut("view.grid"); });
  expect(screen.getByRole("button", { name: "Raster" }).getAttribute("aria-pressed")).toBe("true");
});

it("lets Escape reach playback controls while the focused canvas is playing", () => {
  const { stage } = setup({ busy: true, playback: { active: true, preparing: false, notice: null, canvasRef: { current: null } } });
  const stop = vi.fn();
  document.addEventListener("keydown", stop);
  fireEvent.keyDown(stage, { key: "Escape" });
  document.removeEventListener("keydown", stop);
  expect(stop).toHaveBeenCalledOnce();
});

it("lets idle tool keys and Escape reach the central keymap without changing tools locally", () => {
  const { stage, viewport } = setup();
  stage.focus();
  const receive = vi.fn();
  document.addEventListener("keydown", receive);
  try {
    for (const key of ["v", "h", "t", "q", "f", "Escape"]) {
      fireEvent.keyDown(stage, { key });
      fireEvent.keyUp(stage, { key });
    }
    expect(receive).toHaveBeenCalledTimes(6);
    expect(viewport.getAttribute("data-tool")).toBe("select");
  } finally { document.removeEventListener("keydown", receive); }
});


it("uses the engine's composition-aware text default for both preview and creation", async () => {
  const { viewport, point, execute } = setup({ layers: [], selectedLayers: [] });
  await chooseTool("Text");
  fireEvent.pointerDown(viewport, point(160, 90));
  const field = screen.getByRole("textbox", { name: "Text in der Vorschau" });
  fireEvent.change(field, { target: { value: "Small" } });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("l8engine_live_preview", { params: expect.objectContaining({ batch: { label: "Edit Text", steps: [
    { command: "layer.newText", params: { comp: 10, text: "Small", position: [160, 90], fill: "#7065ee", justify: "left" } },
  ] } }) }));
  fireEvent.submit(field.closest("form") ?? field);
  await waitFor(() => expect(execute).toHaveBeenCalledWith("layer.newText", { text: "Small", position: [160, 90], fill: "#7065ee", justify: "left" }));
});

it("opens the text under a double-click that lands on the capturing viewport", async () => {
  const { viewport, point, execute } = setup({ layers: [viewerLayer({ isText: true, text: "Before" })] });
  fireEvent.doubleClick(viewport, point(5, 5));
  expect(screen.queryByRole("textbox", { name: "Text in der Vorschau" })).toBeNull();
  fireEvent.doubleClick(viewport, point(100, 60));
  const textarea = screen.getByRole("textbox", { name: "Text in der Vorschau" });
  fireEvent.change(textarea, { target: { value: "After" } });
  fireEvent.doubleClick(textarea, point(100, 60));
  expect(textarea).toHaveProperty("value", "After");
  fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true });
  await waitFor(() => expect(execute).toHaveBeenCalledWith("layer.setText", { comp: 10, layer: 1, text: "After" }));
});

it("opens the front text on a double-click even if a layer behind it is selected", () => {
  const { viewport, point } = setup({ selectedLayers: [2], layers: [viewerLayer({ isText: true, text: "Vorn" }), viewerLayer({ id: 2 })] });
  fireEvent.doubleClick(viewport, point(100, 60));
  expect(screen.getByRole("textbox", { name: "Text in der Vorschau" })).toHaveProperty("value", "Vorn");
});

it("opens the selected text on a double-click when another text covers it", () => {
  const { viewport, point } = setup({ selectedLayers: [2], layers: [viewerLayer({ isText: true, text: "Vorn" }), viewerLayer({ id: 2, isText: true, text: "Hinten" })] });
  fireEvent.doubleClick(viewport, point(100, 60));
  expect(screen.getByRole("textbox", { name: "Text in der Vorschau" })).toHaveProperty("value", "Hinten");
});
