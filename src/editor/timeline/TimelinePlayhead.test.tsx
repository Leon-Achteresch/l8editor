import { act, render } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { createPreviewClock } from "../playback/lib/preview-clock";
import { LayerTimeline } from "./LayerTimeline";
import { TrackTimeline } from "./TrackTimeline";
import type { TimelineProps } from "./types/timeline";

const { rendered } = vi.hoisted(() => ({ rendered: vi.fn() }));
vi.mock("./TimelineZoom", () => ({ TimelineZoom: () => { rendered(); return null; } }));

beforeEach(() => { rendered.mockClear(); });

const props: TimelineProps = { comp: { id: 1, name: "Main", width: 1920, height: 1080, frameRate: 25, duration: 10, layers: [] }, time: 2, selectedLayers: [], busy: true, execute: vi.fn() };

it.each([["Ebenen", LayerTimeline, ".layer-playhead-area > i"], ["Spuren", TrackTimeline, ".layer-playhead-area > i"]] as const)("moves only the playhead during playback (%s)", (_name, Timeline, selector) => {
  const clock = createPreviewClock();
  const { container } = render(<Timeline {...props} clock={clock} />);
  const playhead = container.querySelector<HTMLElement>(selector);
  const slider = container.querySelector<HTMLInputElement>('input[type="range"]');
  expect(playhead?.style.left).toBe("20%");
  const renders = rendered.mock.calls.length;
  for (let frame = 100; frame < 125; frame++) act(() => clock.update(frame / 25));
  expect(playhead?.style.left).toBe("49.6%");
  expect(slider?.value).toBe("124");
  expect(rendered).toHaveBeenCalledTimes(renders);
  act(() => clock.update(null));
  expect(playhead?.style.left).toBe("20%");
});
