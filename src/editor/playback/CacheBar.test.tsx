import { act, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { CacheBar } from "./CacheBar";
import { PlaybackStatus } from "./PlaybackStatus";
import { createLiveValue } from "./lib/live-value";
import type { FrameRange } from "./types/frame-cache";
import type { PreviewProgress } from "./types/preview";

it("marks exactly the prerendered parts of the composition", () => {
  const cache = createLiveValue<readonly FrameRange[]>([]);
  const { container } = render(<CacheBar cache={cache} duration={10} frameRate={30} />);
  expect(container.querySelectorAll("span")).toHaveLength(0);
  act(() => cache.set([[0, 149], [270, 299]]));
  const [first, second] = container.querySelectorAll("span");
  expect([first.style.left, first.style.width, second.style.left, second.style.width]).toEqual(["0%", "50%", "90%", "10%"]);
  act(() => cache.set([]));
  expect(container.querySelectorAll("span")).toHaveLength(0);
});

it("reports progress while preparing and otherwise only a notice", () => {
  const progress = createLiveValue<PreviewProgress>({ share: 0.25, waitMs: 4_000 });
  const { container, rerender } = render(<PlaybackStatus preparing progress={progress} notice={null} />);
  expect(screen.getByRole("status").textContent).toBe("Vorrendern · 25 % · Start in 4 s");
  expect(screen.getByRole("progressbar").getAttribute("value")).toBe("0.25");
  rerender(<PlaybackStatus preparing={false} progress={progress} notice="Vorschauspeicher voll" />);
  expect(screen.getByRole("status").textContent).toBe("Vorschauspeicher voll");
  expect(screen.queryByRole("progressbar")).toBeNull();
  rerender(<PlaybackStatus preparing={false} progress={progress} notice={null} />);
  expect(container.childElementCount).toBe(0);
});
