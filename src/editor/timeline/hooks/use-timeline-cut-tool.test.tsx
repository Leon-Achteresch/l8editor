import { fireEvent, renderHook, act } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useTimelineCutTool } from "./use-timeline-cut-tool";
import type { TimelineWorkspaceProps } from "../types/workspace";

function options(): TimelineWorkspaceProps {
  return {
    comp: { id: 1, name: "Main", width: 640, height: 360, duration: 5, frameRate: 30, layers: [
      { id: 7, name: "Clip", type: "Text", in: 0, out: 5, start: 0, stretch: 100 },
      { id: 8, name: "Locked", type: "Text", in: 0, out: 5, start: 0, stretch: 100, switches: { locked: true } },
    ] }, time: 1, busy: false, selectedLayers: [], execute: vi.fn().mockResolvedValue(true), view: "layers", onViewChange: vi.fn(),
  };
}
function press(key: string) {
  fireEvent.keyDown(document, { key });
  fireEvent.keyUp(document, { key });
}
it("enters a persistent cut mode without splitting, cuts repeatedly, and exits with V or Escape", async () => {
  const props = options();
  const { result } = renderHook(() => useTimelineCutTool(props));
  press("c");
  expect(result.current.cutMode).toBe(true);
  expect(props.execute).not.toHaveBeenCalled();
  await act(async () => result.current.onCut(7, 2));
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("engine.batch", { label: "Clip schneiden", atomic: true, steps: [
    { command: "time.set", params: { time: 2 } },
    { command: "edit.splitLayer", params: { layers: [7] } },
    { command: "time.set", params: { time: 1 } },
  ] });
  await act(async () => result.current.onCut(7, 3));
  expect(props.execute).toHaveBeenCalledTimes(2);
  expect(result.current.cutMode).toBe(true);
  press("v");
  expect(result.current.cutMode).toBe(false);
  press("c");
  press("Escape");
  expect(result.current.cutMode).toBe(false);
});
it("ignores locked clips, boundaries, invalid positions and concurrent cuts", async () => {
  const props = options();
  const { result } = renderHook(() => useTimelineCutTool(props));
  press("c");
  await act(async () => {
    result.current.onCut(8, 2);
    result.current.onCut(7, 0);
    result.current.onCut(7, 5);
    result.current.onCut(7, NaN);
    result.current.onCut(999, 2);
  });
  expect(props.execute).not.toHaveBeenCalled();
  await act(async () => {
    result.current.onCut(7, 2);
    result.current.onCut(7, 3);
  });
  expect(props.execute).toHaveBeenCalledTimes(1);
});
it("keeps typing and dialogs isolated and disables cutting while busy or in the render list", () => {
  const props = options();
  const { result, rerender } = renderHook((p) => useTimelineCutTool(p), { initialProps: props });
  const input = document.createElement("input");
  document.body.append(input);
  input.focus();
  fireEvent.keyDown(input, { key: "c" });
  fireEvent.keyUp(input, { key: "c" });
  expect(result.current.cutMode).toBe(false);
  input.remove();
  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  document.body.append(dialog);
  press("c");
  expect(result.current.cutMode).toBe(false);
  dialog.remove();
  rerender({ ...props, busy: true });
  press("c");
  expect(result.current.cutMode).toBe(false);
  rerender({ ...props, view: "render" });
  press("c");
  expect(result.current.cutMode).toBe(false);
});
