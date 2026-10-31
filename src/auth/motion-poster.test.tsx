import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { MotionPoster } from "./motion-poster";

it("lets keyboard and pointer users explore a specific animation frame", () => {
  render(<MotionPoster />);
  const timeline = screen.getByRole("slider", { name: "Explore the motion" });
  expect(timeline.getAttribute("aria-valuetext")).toBe("Frame 48 of 120");
  fireEvent.change(timeline, { target: { value: "90" } });
  expect(timeline.getAttribute("aria-valuetext")).toBe("Frame 90 of 120");
  expect(screen.getByText("090")).toBeTruthy();
});
