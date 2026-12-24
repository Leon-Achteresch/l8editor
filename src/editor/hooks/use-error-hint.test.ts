import { renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useErrorHint } from "./use-error-hint";

const info = vi.hoisted(() => vi.fn());
vi.mock("@/lib/toast", () => ({ toast: { info } }));
beforeEach(() => { info.mockReset(); });

it("tells quietly why a command does nothing here, each time it is tried", () => {
  const { result, rerender } = renderHook(useErrorHint, { initialProps: "select a visible clip to flip" as string | null });
  expect(result.current).toBe(true);
  expect(info).toHaveBeenCalledExactlyOnceWith("Hier gibt es kein Bild zum Spiegeln.", { id: "editor-hint" });
  rerender(null);
  expect(result.current).toBe(false);
  rerender("no unlocked clip under the playhead");
  expect(info).toHaveBeenLastCalledWith("Unter dem Abspielkopf liegt kein bearbeitbarer Clip.", { id: "editor-hint" });
  rerender(null);
  rerender("no unlocked clip under the playhead");
  expect(info).toHaveBeenCalledTimes(3);
});

it.each([
  "cannot write D:\\no composition.ecproj: (os error 112)",
  "cannot read /tmp/no keyframes.ecproj: permission denied",
  "tracking failed: nothing to track in that direction",
  "this frame takes too long to draw",
  "decoder not available",
  "something unexpected happened here",
  "Nicht alle Dateien konnten importiert werden:\n/tmp/no composition.png: I/O error",
])("keeps the red message for a real failure: %s", (error) => {
  const { result } = renderHook(useErrorHint, { initialProps: error as string | null });
  expect(result.current).toBe(false);
  expect(info).not.toHaveBeenCalled();
});
