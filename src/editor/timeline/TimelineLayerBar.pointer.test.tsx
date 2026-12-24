import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TimelineLayerBar } from "./TimelineLayerBar";
import { SnapTargetsContext } from "./lib/snap-context";

it("ignores movement and release from a second pointer without losing the active drag", () => {
  const execute = vi.fn().mockResolvedValue(true);
  render(<TimelineLayerBar layer={{ id: 1, name: "Clip", type: "Text", in: 0, out: 2, start: 0, stretch: 100 }} duration={5} frameRate={30} selected busy={false} execute={execute} />);
  const bar = screen.getByRole("button", { name: "Clip verschieben" });
  const cell = bar.closest(".layer-time-cell");
  if (!cell) throw new Error("Missing cell");
  vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 500, 30));
  fireEvent.pointerDown(bar, { pointerId: 1, clientX: 0, button: 0 });
  fireEvent.pointerMove(bar, { pointerId: 1, clientX: 100 });
  expect(bar.style.left).toBe("20%");
  fireEvent.pointerDown(bar, { pointerId: 2, clientX: 200, button: 0 });
  fireEvent.pointerMove(bar, { pointerId: 2, clientX: 200 });
  expect(bar.style.left).toBe("20%");
  fireEvent.pointerUp(bar, { pointerId: 2, clientX: 200 });
  expect(execute).not.toHaveBeenCalled();
  fireEvent.pointerUp(bar, { pointerId: 1, clientX: 100 });
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [1], delta: 1 });
});

it("uses the final pen position even when no pointermove was delivered", () => {
  const execute = vi.fn().mockResolvedValue(true);
  render(<TimelineLayerBar layer={{ id: 1, name: "Clip", type: "Text", in: 0, out: 2, start: 0, stretch: 100 }} duration={5} frameRate={30} selected busy={false} execute={execute} />);
  const bar = screen.getByRole("button", { name: "Clip verschieben" });
  const cell = bar.closest(".layer-time-cell");
  if (!cell) throw new Error("Missing cell");
  vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 500, 30));
  fireEvent.pointerDown(bar, { pointerId: 1, pointerType: "pen", clientX: 0, button: 0 });
  fireEvent.pointerUp(bar, { pointerId: 1, pointerType: "pen", clientX: 100 });
  fireEvent.click(bar);
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [1], delta: 1 });
});

function snappingBar(targets: number[], layer = { id: 1, name: "Clip", type: "Text", in: 0, out: 2, start: 0, stretch: 100 }) {
  const execute = vi.fn().mockResolvedValue(true);
  render(<SnapTargetsContext value={() => targets}><TimelineLayerBar layer={layer} duration={10} frameRate={30} selected busy={false} execute={execute} /></SnapTargetsContext>);
  const bar = screen.getByRole("button", { name: "Clip verschieben" });
  const cell = bar.closest(".layer-time-cell");
  if (!cell) throw new Error("Missing cell");
  vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 30));
  return { bar, execute };
}

it("pulls either edge of a moved clip onto a nearby cut and shows it", () => {
  const { bar, execute } = snappingBar([5]);
  fireEvent.pointerDown(bar, { pointerId: 1, clientX: 0, button: 0 });
  fireEvent.pointerMove(bar, { pointerId: 1, clientX: 294 });
  expect(parseFloat(bar.style.left)).toBeCloseTo(30);
  expect(bar.dataset.snapped).toBe("true");
  fireEvent.pointerMove(bar, { pointerId: 1, clientX: 250 });
  expect(bar.dataset.snapped).toBeUndefined();
  fireEvent.pointerUp(bar, { pointerId: 1, clientX: 294 });
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [1], delta: expect.closeTo(3) });
});

it("moves freely while Alt is held", () => {
  const { bar, execute } = snappingBar([5]);
  fireEvent.pointerDown(bar, { pointerId: 1, clientX: 0, button: 0 });
  fireEvent.pointerMove(bar, { pointerId: 1, clientX: 290, altKey: true });
  expect(bar.dataset.snapped).toBeUndefined();
  fireEvent.pointerUp(bar, { pointerId: 1, clientX: 290, altKey: true });
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [1], delta: expect.closeTo(2.9) });
});

it("does not jump to a cut before the clip is moved", () => {
  const { bar, execute } = snappingBar([0.05]);
  fireEvent.pointerDown(bar, { pointerId: 1, clientX: 0, button: 0 });
  fireEvent.pointerMove(bar, { pointerId: 1, clientX: 1 });
  expect(bar.style.left).toBe("0%");
  fireEvent.pointerUp(bar, { pointerId: 1, clientX: 1 });
  expect(execute).not.toHaveBeenCalled();
});

it("keeps a clip that is longer than the composition in place instead of jumping left", () => {
  const { bar, execute } = snappingBar([], { id: 1, name: "Clip", type: "Footage", in: 2, out: 14, start: 2, stretch: 100 });
  fireEvent.pointerDown(bar, { pointerId: 1, clientX: 0, button: 0 });
  fireEvent.pointerMove(bar, { pointerId: 1, clientX: 20 });
  expect(bar.style.left).toBe("20%");
  fireEvent.pointerUp(bar, { pointerId: 1, clientX: -100 });
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [1], delta: -1 });
});

it("keeps a clip that starts before the composition in place", () => {
  const { bar, execute } = snappingBar([], { id: 1, name: "Clip", type: "Footage", in: -6, out: 4, start: -6, stretch: 100 });
  fireEvent.pointerDown(bar, { pointerId: 1, clientX: 0, button: 0 });
  fireEvent.pointerMove(bar, { pointerId: 1, clientX: -20 });
  expect(bar.style.width).toBe("40%");
  fireEvent.pointerUp(bar, { pointerId: 1, clientX: 100 });
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [1], delta: 1 });
});

function lastClip(sourceEnd: number | null, more: Record<string, unknown> = {}) {
  const execute = vi.fn().mockResolvedValue(true);
  render(<TimelineLayerBar layer={{ id: 1, name: "Clip", type: "Footage", in: 2, out: 5, start: 0, stretch: 100, sourceEnd, ...more }} duration={5} frameRate={30} selected busy={false} execute={execute} />);
  const handle = screen.getByRole("slider", { name: "Clip Ende" });
  const cell = handle.closest(".layer-time-cell");
  if (!cell) throw new Error("Missing cell");
  vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 500, 30));
  return { handle, execute };
}

it("pulls the last clip of a full composition out again as far as its source goes", () => {
  const { handle, execute } = lastClip(8);
  fireEvent.pointerDown(handle, { pointerId: 1, clientX: 500, button: 0 });
  fireEvent.pointerMove(handle, { pointerId: 1, clientX: 600 });
  expect(screen.getByText("00:00:06:00")).toBeTruthy();
  fireEvent.pointerUp(handle, { pointerId: 1, clientX: 900 });
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [1], out: 8, extend: true });
});

it("makes a full composition longer with the arrow key", () => {
  const { handle, execute } = lastClip(null);
  fireEvent.keyDown(handle, { key: "ArrowRight" });
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [1], out: expect.closeTo(5 + 1 / 30), extend: true });
});

it("keeps music inside a full composition", () => {
  const { handle, execute } = lastClip(60, { audioOnly: true });
  fireEvent.keyDown(handle, { key: "ArrowRight" });
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [1], out: 5 });
});
