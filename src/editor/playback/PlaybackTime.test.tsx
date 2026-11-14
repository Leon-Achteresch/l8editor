import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { PlaybackTime } from "./PlaybackTime";
import { timelineTimecode } from "../timeline/lib/timeline-timecode";

it("shows the timecode and frame number once, preferring the running preview clock", () => {
  const idle = { subscribe: () => () => {}, getTime: () => null, update: () => {} };
  const { rerender } = render(<PlaybackTime time={1.6} clock={idle} frameRate={30} />);
  const output = screen.getByRole("status", { name: "Aktuelle Zeit" });
  expect(output.textContent).toBe(`${timelineTimecode(1.6, 30)}48 f`);
  rerender(<PlaybackTime time={1.6} clock={{ ...idle, getTime: () => 2 }} frameRate={30} />);
  expect(output.textContent).toBe(`${timelineTimecode(2, 30)}60 f`);
});
