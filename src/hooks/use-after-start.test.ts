import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useAfterStart } from "./use-after-start";

function holdIdle() {
  const waiting: IdleRequestCallback[] = [];
  vi.spyOn(window, "requestIdleCallback").mockImplementation((work) => waiting.push(work));
  return () => act(() => { for (const work of waiting.splice(0)) work({ didTimeout: false, timeRemaining: () => 10 }); });
}

it("waits for the start and then for a quiet moment", () => {
  const becomeIdle = holdIdle();
  const { result, rerender } = renderHook(({ started }) => useAfterStart(started), { initialProps: { started: false } });
  becomeIdle();
  expect(result.current).toBe(false);
  rerender({ started: true });
  expect(result.current).toBe(false);
  becomeIdle();
  expect(result.current).toBe(true);
});

it("does not wait when the user already needs the part and keeps it afterwards", () => {
  holdIdle();
  const { result, rerender } = renderHook(({ urgent }) => useAfterStart(false, urgent), { initialProps: { urgent: false } });
  rerender({ urgent: true });
  expect(result.current).toBe(true);
  rerender({ urgent: false });
  expect(result.current).toBe(true);
});
