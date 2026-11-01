import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { InlineSlider } from "./range-slider-inline";

it("supports keyboard stops, endpoints and disabled controls", () => {
  const change = vi.fn();
  const { rerender } = render(<InlineSlider label="Deckkraft" min={0} max={100} value={0} onValueChange={change} />);
  const slider = screen.getByRole("slider", { name: "Deckkraft" });
  fireEvent.keyDown(slider, { key: "ArrowRight" });
  expect(change).toHaveBeenLastCalledWith(11);
  fireEvent.keyDown(slider, { key: "End" });
  expect(change).toHaveBeenLastCalledWith(100);
  fireEvent.keyDown(slider, { key: "Home" });
  expect(change).toHaveBeenLastCalledWith(0);
  change.mockClear();
  rerender(<InlineSlider label="Deckkraft" disabled value={0} onValueChange={change} />);
  fireEvent.keyDown(slider, { key: "ArrowRight" });
  expect(change).not.toHaveBeenCalled();
});
