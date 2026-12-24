import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useMaskEditingStore } from "@/stores/mask-editing-store";
import { createLiveValue } from "../../playback/lib/live-value";
import { CanvasStage } from "../CanvasStage";
import type { Point, ViewerLayer } from "../types/scene";
import { MaskEditor } from "./MaskEditor";
import type { LayerMask } from "./types/mask";

const onPreview = vi.fn();
const onCommit = vi.fn();
const onCancel = vi.fn();
const onClose = vi.fn();
const corner = (): Point => [0, 0];
const mask: LayerMask = { uid: 40, name: "Maske 1", path: "masks/#1/path", featherPath: "masks/#1/feather", feather: [5, 40],
  shape: { vertices: [[0, 0], [50, 0], [50, 50], [0, 50]], in_tangents: [corner(), corner(), corner(), corner()], out_tangents: [corner(), corner(), corner(), corner()], closed: true } };
const layer: ViewerLayer = { id: 7, quad: [[0, 0], [100, 0], [100, 100], [0, 100]], matrix: [[2, 0, 10], [0, 2, 0], [0, 0, 1]], parentMatrix: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], parent: null,
  anchor: [0, 0, 0], position: [0, 0, 0], scale: [200, 200, 100], rotation: 0, separated: false, editable: true, locked: false, text: null, isText: false, space: null };
const target = { comp: 1, layer: 7, time: 2, timeBase: "comp" };

beforeEach(() => {
  useMaskEditingStore.getState().setLayer("1:7");
  for (const spy of [onPreview, onCommit, onCancel, onClose]) spy.mockReset();
  onCommit.mockResolvedValue(true);
  Element.prototype.setPointerCapture = vi.fn();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 200));
});

function setup() {
  const view = (time: number) => <MaskEditor comp={1} layer={layer} masks={[mask]} width={200} height={200} scale={1} time={time} busy={false} onPreview={onPreview} onCommit={onCommit} onCancel={onCancel} onClose={onClose} />;
  const { container, rerender, unmount } = render(view(2));
  const editor = screen.getByRole("group", { name: "Maske 1 formen" });
  const points = () => [...container.querySelectorAll('[data-handle="point"]')];
  const press = (element: Element | null, x: number, y: number, init = {}) => { if (element) fireEvent.pointerDown(element, { pointerId: 1, button: 0, clientX: x, clientY: y, ...init }); };
  const drag = async (element: Element | null, from: [number, number], to: [number, number]) => {
    press(element, ...from);
    fireEvent.pointerMove(editor, { pointerId: 1, buttons: 1, clientX: to[0], clientY: to[1] });
    await act(async () => { fireEvent.pointerUp(editor, { pointerId: 1, clientX: to[0], clientY: to[1] }); });
  };
  return { container, editor, points, press, drag, unmount, seek: (time: number) => rerender(view(time)) };
}

it("drags a point as one undoable step and shows it live", async () => {
  const { points, drag } = setup();
  await drag(points()[1], [110, 0], [130, 10]);
  const step = { command: "prop.set", params: { ...target, path: "masks/#1/path", value: { t: "Path", v: { ...mask.shape, vertices: [[0, 0], [expect.closeTo(60), 5], [50, 50], [0, 50]] } } } };
  expect(onPreview).toHaveBeenCalledWith({ label: "Edit Mask Path", steps: [step] });
  expect(onCommit).toHaveBeenCalledExactlyOnceWith("engine.batch", { label: "Edit Mask Path", steps: [step] });
});

it("adds a point where the outline is clicked", async () => {
  const { container, editor, press } = setup();
  press(container.querySelector(".mask-edge"), 110, 50);
  await act(async () => { fireEvent.pointerUp(editor, { pointerId: 1, clientX: 110, clientY: 50 }); });
  expect(onCommit).toHaveBeenCalledExactlyOnceWith("engine.batch", { label: "Add Vertex", steps: [
    { command: "mask.insertVertex", params: { comp: 1, layer: 7, mask: 40, segment: 1, t: 0.5 } }, { command: "mask.selectVertices", params: { vertices: [] } },
  ] });
});

it("deletes the picked point but never the last three", async () => {
  const { editor, points, press } = setup();
  const vertices = [{ layer: 7, mask: 40, index: 2 }];
  press(points()[2], 110, 100);
  fireEvent.pointerUp(editor, { pointerId: 1, clientX: 110, clientY: 100 });
  await act(async () => { fireEvent.keyDown(editor, { key: "Delete" }); });
  expect(onCommit).toHaveBeenCalledExactlyOnceWith("engine.batch", { label: "Delete Mask Vertices", steps: [{ command: "mask.selectVertices", params: { vertices } }, { command: "mask.deleteVertices", params: { vertices } }] });
  onCommit.mockClear();
  for (const index of [0, 1]) {
    press(points()[index], 0, 0, { shiftKey: true });
    fireEvent.pointerUp(editor, { pointerId: 1, clientX: 0, clientY: 0 });
  }
  await act(async () => { fireEvent.keyDown(editor, { key: "Delete" }); });
  expect(onCommit).not.toHaveBeenCalled();
});

it("turns a point round or sharp with a double click", async () => {
  const { editor, points, press } = setup();
  for (const index of [2, 3, 3]) {
    press(points()[index], 10, 100);
    await act(async () => { fireEvent.pointerUp(editor, { pointerId: 1, clientX: 10, clientY: 100 }); });
  }
  expect(onCommit).toHaveBeenCalledExactlyOnceWith("mask.convertVertex", { comp: 1, layer: 7, mask: 40, index: 3 });
});

it("softens the edge with its handle and never below zero", async () => {
  const { container, drag } = setup();
  const handle = container.querySelector('[data-handle="feather"]');
  await drag(handle, [150, 50], [170, 50]);
  expect(onCommit).toHaveBeenLastCalledWith("engine.batch", { label: "Edit Mask Feather", steps: [{ command: "prop.set", params: { ...target, path: "masks/#1/feather", value: [15, 50] } }] });
  await drag(handle, [150, 50], [50, 50]);
  expect(onCommit).toHaveBeenLastCalledWith("engine.batch", expect.objectContaining({ steps: [expect.objectContaining({ params: expect.objectContaining({ value: [0, 0] }) })] }));
});

it("cancels a running drag with Escape and leaves with the next one", () => {
  const { editor, points, press } = setup();
  press(points()[0], 10, 0);
  fireEvent.pointerMove(editor, { pointerId: 1, buttons: 1, clientX: 60, clientY: 0 });
  fireEvent.keyDown(editor, { key: "Escape" });
  expect(onCancel).toHaveBeenCalledOnce();
  fireEvent.pointerUp(editor, { pointerId: 1, clientX: 60, clientY: 0 });
  expect(onCommit).not.toHaveBeenCalled();
  fireEvent.keyDown(editor, { key: "Escape" });
  expect(onClose).toHaveBeenCalledOnce();
});

it("moves the whole mask with the arrow keys", async () => {
  const { editor } = setup();
  await act(async () => { fireEvent.keyDown(editor, { key: "ArrowRight", shiftKey: true }); });
  expect(onCommit.mock.calls[0]?.[1].steps[0].params.value.v.vertices[0]).toEqual([5, 0]);
});

it("starts nothing new while a change is still being saved", async () => {
  let finish = (_saved: boolean) => {};
  onCommit.mockReturnValueOnce(new Promise<boolean>((resolve) => { finish = resolve; }));
  const { container, editor, points, press, drag } = setup();
  press(container.querySelector(".mask-edge"), 110, 50);
  fireEvent.pointerUp(editor, { pointerId: 1, clientX: 110, clientY: 50 });
  await drag(points()[0], [10, 0], [60, 0]);
  fireEvent.keyDown(editor, { key: "ArrowRight" });
  expect(onCommit).toHaveBeenCalledOnce();
  await act(async () => { finish(true); });
  await drag(points()[0], [10, 0], [60, 0]);
  expect(onCommit).toHaveBeenCalledTimes(2);
});

it("drops a drag when the time changes, the button is already up or the editor goes away", async () => {
  const { editor, points, press, seek, unmount } = setup();
  press(points()[0], 10, 0);
  fireEvent.pointerMove(editor, { pointerId: 1, buttons: 1, clientX: 60, clientY: 0 });
  seek(3);
  await act(async () => { fireEvent.pointerUp(editor, { pointerId: 1, clientX: 60, clientY: 0 }); });
  press(points()[0], 10, 0);
  fireEvent.pointerMove(editor, { pointerId: 1, buttons: 0, clientX: 60, clientY: 0 });
  press(points()[0], 10, 0);
  unmount();
  expect(onCancel).toHaveBeenCalledTimes(3);
  expect(onCommit).not.toHaveBeenCalled();
});

it("keeps shortcuts away from the project while dragging", () => {
  const { editor, points, press } = setup();
  expect(fireEvent.keyDown(editor, { key: "z", ctrlKey: true })).toBe(true);
  press(points()[0], 10, 0);
  expect(fireEvent.keyDown(editor, { key: "z", ctrlKey: true })).toBe(false);
  expect(fireEvent.keyDown(editor, { key: " " })).toBe(false);
});

it("hands the keyboard to the mask whenever the canvas gets the focus", () => {
  render(<CanvasStage stageRef={{ current: null }} layout={{ width: 10, height: 10, scale: 1, left: 0, top: 0 }} pan={createLiveValue<Point>([0, 0])} hintId="hint" onKeyDown={vi.fn()} delegate=".mask-editor"><svg className="mask-editor" tabIndex={0} role="group" aria-label="Maske" /></CanvasStage>);
  act(() => screen.getByRole("region", { name: "Komposition bearbeiten" }).focus());
  expect(document.activeElement).toBe(screen.getByRole("group", { name: "Maske" }));
});

it("takes the focus only when it was just opened and keeps its points across scrubbing", () => {
  const first = setup();
  expect(document.activeElement).toBe(first.editor);
  first.press(first.points()[1], 110, 0);
  fireEvent.pointerUp(first.editor, { pointerId: 1, clientX: 110, clientY: 0 });
  first.unmount();
  const { editor, points } = setup();
  expect(document.activeElement).not.toBe(editor);
  expect(points().map((point) => point.hasAttribute("data-selected"))).toEqual([false, true, false, false]);
});

it("deletes picked points on request from elsewhere, for example after scrubbing", async () => {
  const { editor, points, press, unmount } = setup();
  press(points()[1], 110, 0);
  fireEvent.pointerUp(editor, { pointerId: 1, clientX: 110, clientY: 0 });
  await act(async () => { useMaskEditingStore.getState().erase?.(); });
  expect(onCommit).toHaveBeenCalledExactlyOnceWith("engine.batch", expect.objectContaining({ label: "Delete Mask Vertices" }));
  unmount();
  expect(useMaskEditingStore.getState().erase).toBeNull();
});
