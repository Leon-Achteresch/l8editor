import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BUSY_DELAY_MS, useCommandActivity } from "./use-command-activity";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function setup() {
  let renders = 0;
  const { result } = renderHook(() => { renders += 1; return useCommandActivity(); });
  return { result, renders: () => renders };
}

it("reports a short command immediately without rendering a busy editor", () => {
  const { result, renders } = setup();
  const before = renders();
  act(() => { result.current.begin(); });
  expect(result.current.running.get()).toBe(true);
  act(() => { vi.advanceTimersByTime(BUSY_DELAY_MS - 1); });
  expect(renders()).toBe(before);
  act(() => { result.current.finish(); });
  expect(result.current.running.get()).toBe(false);
  act(() => { vi.advanceTimersByTime(BUSY_DELAY_MS * 2); });
  expect(result.current.busy).toBe(false);
});

it("shows a command as busy once it takes noticeably long", () => {
  const { result } = setup();
  act(() => { result.current.begin(); vi.advanceTimersByTime(BUSY_DELAY_MS); });
  expect(result.current.busy).toBe(true);
  act(() => { result.current.finish(); });
  expect(result.current.busy).toBe(false);
  expect(result.current.running.get()).toBe(false);
});

it("keeps running while queued commands follow each other without a pause", () => {
  const { result } = setup();
  act(() => { result.current.begin(); });
  act(() => { vi.advanceTimersByTime(100); result.current.finish(); result.current.begin(); });
  expect(result.current.running.get()).toBe(true);
  act(() => { vi.advanceTimersByTime(BUSY_DELAY_MS - 100); });
  expect(result.current.busy).toBe(true);
  act(() => { result.current.finish(); });
  expect(result.current.busy).toBe(false);
});
