import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TimelineLayerBar } from "./TimelineLayerBar";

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
