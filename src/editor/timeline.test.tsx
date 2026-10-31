import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Timeline } from "./timeline";
import type { Snapshot } from "./types/editor";
const comp: NonNullable<Snapshot["comp"]> = { id: 1, name: "Comp", width: 64, height: 36, duration: 5, frameRate: 30, layers: [] };
it("keeps timeline position in sync with external frame navigation and commits pointer scrubbing", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const { rerender } = render(<Timeline comp={comp} time={2} selectedLayers={[]} busy={false} execute={execute} />);
  const slider = screen.getByRole("slider", { name: "Zeitposition" });
  expect(slider.getAttribute("value")).toBe("2");
  fireEvent.change(slider, { target: { value: "3" } });
  expect(execute).not.toHaveBeenCalled();
  fireEvent.pointerUp(slider);
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { time: 3 });
  rerender(<Timeline comp={comp} time={1} selectedLayers={[]} busy={false} execute={execute} />);
  expect(slider.getAttribute("value")).toBe("1");
});
it("commits keyboard navigation once on release", () => {
  const execute = vi.fn().mockResolvedValue(true);
  render(<Timeline comp={comp} time={2} selectedLayers={[]} busy={false} execute={execute} />);
  const slider = screen.getByRole("slider", { name: "Zeitposition" });
  fireEvent.change(slider, { target: { value: "2.5" } });
  fireEvent.keyUp(slider, { key: "ArrowRight" });
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { time: 2.5 });
});

it("selects a layer from its timeline row and reflects the current selection", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const layer = { id: 7, name: "Title", type: "Text", in: 0, out: 5, start: 0, stretch: 1 };
  const { rerender } = render(<Timeline comp={{ ...comp, layers: [layer] }} time={0} selectedLayers={[]} busy={false} execute={execute} />);
  const row = screen.getByRole("button", { name: /Title/ });
  fireEvent.click(row);
  expect(execute).toHaveBeenCalledWith("layer.select", { layers: [7] });
  rerender(<Timeline comp={{ ...comp, layers: [layer] }} time={0} selectedLayers={[7]} busy={false} execute={execute} />);
  expect(row.getAttribute("aria-pressed")).toBe("true");
});
