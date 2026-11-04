import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WELCOME_STILL_PROGRESS } from "../lib/welcome-loop";
import { useWelcomePlayback } from "./use-welcome-playback";

const preference = vi.hoisted(() => ({ reducedMotion: false }));
vi.mock("@/hooks/use-motion-feedback", () => ({ useMotionFeedback: () => preference }));
beforeEach(() => { preference.reducedMotion = false; });
afterEach(() => { vi.restoreAllMocks(); });

it("advances the loop and freezes the current frame while paused", async () => {
  const { result } = renderHook(useWelcomePlayback);
  await waitFor(() => expect(result.current.progress.get()).toBeGreaterThan(0));
  act(() => result.current.togglePlayback());
  await new Promise((resolve) => setTimeout(resolve, 35));
  const frame = result.current.progress.get();
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(result.current.progress.get()).toBe(frame);
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.progress.get()).toBeGreaterThan(frame));
});

it("stops in hidden tabs and keeps an explicit pause when the tab becomes visible", async () => {
  const { result } = renderHook(useWelcomePlayback);
  await waitFor(() => expect(result.current.progress.get()).toBeGreaterThan(0));
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  await new Promise((resolve) => setTimeout(resolve, 35));
  const frame = result.current.progress.get();
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(result.current.progress.get()).toBe(frame);
  act(() => result.current.togglePlayback());
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(result.current.progress.get()).toBe(frame);
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.progress.get()).toBeGreaterThan(frame));
});

it("shows a still frame and responds to a changed reduced-motion preference", async () => {
  preference.reducedMotion = true;
  const { result, rerender } = renderHook(useWelcomePlayback);
  expect(result.current.progress.get()).toBe(WELCOME_STILL_PROGRESS);
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(result.current.progress.get()).toBe(WELCOME_STILL_PROGRESS);
  preference.reducedMotion = false;
  rerender();
  await waitFor(() => expect(result.current.progress.get()).toBeGreaterThan(0));
  preference.reducedMotion = true;
  rerender();
  expect(result.current.progress.get()).toBe(WELCOME_STILL_PROGRESS);
});
