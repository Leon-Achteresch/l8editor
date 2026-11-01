import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useMatchCutPreview } from "./use-match-cut-preview";
import { createMatchCutPlan } from "../lib/text-match-cut-plan";
import { DEFAULT_MATCH_CUT_SETTINGS } from "../lib/text-match-cut-settings";

const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock("motion/react", () => ({ useReducedMotion: () => motion.reduced }));
const plan = createMatchCutPlan(DEFAULT_MATCH_CUT_SETTINGS, (text, _font, size) => text.length * size * .6);

it("holds the current cut on pause, resumes and cleans up the animation clock", () => {
  motion.reduced = false;
  let next: FrameRequestCallback = () => {};
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => { next = callback; return 42; });
  const cancel = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
  const { result, rerender, unmount } = renderHook(({ playing }) => useMatchCutPreview(plan, playing), { initialProps: { playing: true } });
  act(() => next(1000));
  act(() => next(1200));
  const paused = result.current.scene;
  expect(paused?.index).toBe(1);
  rerender({ playing: false });
  expect(result.current.scene).toBe(paused);
  expect(cancel).toHaveBeenCalledWith(42);
  rerender({ playing: true });
  act(() => next(5000));
  expect(result.current.scene).toBe(paused);
  act(() => next(5200));
  expect(result.current.scene?.index).toBeGreaterThan(paused?.index ?? 0);
  unmount();
  expect(cancel).toHaveBeenCalledTimes(2);
});

it("keeps reduced-motion previews static without starting a clock", () => {
  motion.reduced = true;
  const request = vi.spyOn(window, "requestAnimationFrame");
  const { result } = renderHook(() => useMatchCutPreview(plan, true));
  expect(result.current.scene?.index).toBe(0);
  expect(result.current.running).toBe(false);
  expect(request).not.toHaveBeenCalled();
});
