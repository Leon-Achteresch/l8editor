import { act, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_EDITOR_SETTINGS } from "@/lib/editor-settings";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { useTimelineWheel } from "./use-timeline-wheel";

const onZoom = vi.fn();

function Scroller({ zoom }: { zoom: number }) {
  return <div ref={useTimelineWheel({ zoom, onZoom })} data-testid="scroller" />;
}

function wheel(options: WheelEventInit) {
  const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...options });
  act(() => { screen.getByTestId("scroller").dispatchEvent(event); });
  return event;
}

function show(zoom = 2) {
  const view = render(<Scroller zoom={zoom} />);
  const scroller = screen.getByTestId("scroller");
  Object.defineProperties(scroller, { scrollWidth: { value: 2_000 }, clientWidth: { value: 500 } });
  return { ...view, scroller };
}

beforeEach(() => useEditorSettings.setState(DEFAULT_EDITOR_SETTINGS));

it("zooms with the modifier in whole steps and stays inside the range", () => {
  show(2);
  expect(wheel({ ctrlKey: true, deltaY: -20 }).defaultPrevented).toBe(true);
  expect(onZoom).not.toHaveBeenCalled();
  wheel({ ctrlKey: true, deltaY: -50 });
  expect(onZoom).toHaveBeenLastCalledWith(3);
  wheel({ ctrlKey: true, deltaY: 100 });
  expect(onZoom).toHaveBeenLastCalledWith(1);
});

it("does not zoom past the limits", () => {
  show(8);
  wheel({ ctrlKey: true, deltaY: -100 });
  expect(onZoom).not.toHaveBeenCalled();
});

it("leaves scrolling to the browser until the wheel should move through time", () => {
  const { scroller } = show();
  expect(wheel({ deltaY: 100 }).defaultPrevented).toBe(false);
  act(() => useEditorSettings.getState().change("timeline", { wheel: "horizontal" }));
  expect(wheel({ deltaY: 100 }).defaultPrevented).toBe(true);
  expect(scroller.scrollLeft).toBe(100);
  wheel({ deltaY: 40, shiftKey: true });
  expect([scroller.scrollLeft, scroller.scrollTop]).toEqual([100, 40]);
  expect(wheel({ deltaX: 30, deltaY: 0 }).defaultPrevented).toBe(false);
});
