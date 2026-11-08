import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TimelineLayerBar } from "./TimelineLayerBar";

it("holds a dragged layer at its destination while the engine commits", async () => {
  let resolve: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((done) => { resolve = done; }));
  const layer = { id: 7, name: "Title", type: "Text", in: 0, out: 2, start: 0, stretch: 100 };
  const props = { layer, duration: 5, frameRate: 30, selected: true, busy: false, execute };
  const { rerender } = render(<TimelineLayerBar {...props} />);
  const bar = screen.getByRole("button", { name: "Title verschieben" });
  const cell = bar.closest(".layer-time-cell");
  if (!cell) throw new Error("Missing timeline cell");
  vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 500, 30));
  fireEvent.pointerDown(bar, { pointerId: 1, clientX: 0, button: 0 });
  fireEvent.pointerMove(bar, { pointerId: 1, clientX: 100 });
  fireEvent.pointerUp(bar, { pointerId: 1, clientX: 100 });
  expect(execute).toHaveBeenCalledWith("layer.timing", { layers: [7], delta: 1 });
  expect(bar.style.left).toBe("20%");
  rerender(<TimelineLayerBar {...props} layer={{ ...layer, in: 1, out: 3 }} />);
  expect(bar.style.left).toBe("20%");
  await act(async () => resolve(true));
  expect(bar.style.left).toBe("20%");
});
