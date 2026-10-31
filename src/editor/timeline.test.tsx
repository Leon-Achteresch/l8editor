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
