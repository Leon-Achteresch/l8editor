import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TrackTimeline } from "./TrackTimeline";
import type { Snapshot } from "../types/editor";
const comp: NonNullable<Snapshot["comp"]> = { id: 1, name: "Comp", width: 64, height: 36, duration: 5, frameRate: 30, layers: [] };
it("keeps timeline position in sync with external frame navigation and commits pointer scrubbing", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const { rerender } = render(<TrackTimeline comp={comp} time={2} selectedLayers={[]} busy={false} execute={execute} />);
  const slider = screen.getByRole("slider", { name: "Zeitposition" });
  expect(slider.getAttribute("value")).toBe("60");
  fireEvent.change(slider, { target: { value: "90" } });
  expect(execute).not.toHaveBeenCalled();
  fireEvent.pointerUp(slider);
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { time: 3 });
  rerender(<TrackTimeline comp={comp} time={1} selectedLayers={[]} busy={false} execute={execute} />);
  expect(slider.getAttribute("value")).toBe("30");
});
it("commits keyboard navigation once on release", () => {
  const execute = vi.fn().mockResolvedValue(true);
  render(<TrackTimeline comp={comp} time={2} selectedLayers={[]} busy={false} execute={execute} />);
  const slider = screen.getByRole("slider", { name: "Zeitposition" });
  fireEvent.change(slider, { target: { value: "75" } });
  fireEvent.keyUp(slider, { key: "ArrowRight" });
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { time: 2.5 });
});

it("selects a layer from its timeline row and reflects the current selection", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const layer = { id: 7, name: "Title", type: "Text", in: 0, out: 5, start: 0, stretch: 1 };
  const { rerender } = render(<TrackTimeline comp={{ ...comp, layers: [layer] }} time={0} selectedLayers={[]} busy={false} execute={execute} />);
  const row = screen.getByRole("button", { name: /Title/ });
  fireEvent.click(row);
  expect(execute).toHaveBeenCalledWith("layer.select", { layers: [7] });
  rerender(<TrackTimeline comp={{ ...comp, layers: [layer] }} time={0} selectedLayers={[7]} busy={false} execute={execute} />);
  expect(row.getAttribute("aria-pressed")).toBe("true");
});

it("zooms the timeline and returns to the full composition", () => {
  render(<TrackTimeline comp={comp} time={0} selectedLayers={[]} busy={false} execute={vi.fn()} />);
  const zoom = screen.getByRole("slider", { name: "Timeline-Zoom" });
  const zoomOut = screen.getByRole("button", { name: "Timeline verkleinern" });
  expect(zoomOut.hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Timeline vergrößern" }));
  expect(zoom.getAttribute("value")).toBe("2");
  expect(zoomOut.hasAttribute("disabled")).toBe(false);
  fireEvent.click(zoomOut);
  expect(zoom.getAttribute("value")).toBe("1");
});

it("shows the frame timecode and previews scrubbing before committing", () => {
  const execute = vi.fn();
  render(<TrackTimeline comp={comp} time={1.5} selectedLayers={[]} busy={false} execute={execute} />);
  const slider = screen.getByRole("slider", { name: "Zeitposition" });
  expect(slider.getAttribute("aria-valuetext")).toBe("00:00:01:15");
  fireEvent.change(slider, { target: { value: "75" } });
  expect(slider.getAttribute("aria-valuetext")).toBe("00:00:02:15");
  expect(execute).not.toHaveBeenCalled();
});

it("renders multiple text and image objects as independently selectable clips on a saved video track", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const layers = [
    { id: 1, name: "Intro", type: "Text", in: 0, out: 2, start: 0, stretch: 1 },
    { id: 2, name: "Image", type: "Footage", in: 2, out: 5, start: 0, stretch: 1 },
  ];
  render(<TrackTimeline comp={{ ...comp, layers, timelineTracks: [{ id: "v1", name: "Titel und Bild", kind: "video", layers: [1, 2] }] }} time={0} selectedLayers={[]} busy={false} execute={execute} />);
  const track = screen.getByRole("region", { name: "V1 Titel und Bild" });
  expect(track.contains(screen.getByRole("button", { name: "Intro" }))).toBe(true);
  expect(track.contains(screen.getByRole("button", { name: "Image" }))).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Image" }));
  expect(execute).toHaveBeenCalledWith("layer.select", { layers: [2] });
});

it("saves clip timing and explicit track assignment together", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const layers = [{ id: 7, name: "Title", type: "Text", in: 0, out: 5, start: 0, stretch: 1 }];
  const tracks = [{ id: "v1", name: "Video 1", kind: "video" as const, layers: [7] }, { id: "v2", name: "Video 2", kind: "video" as const, layers: [] }];
  render(<TrackTimeline comp={{ ...comp, layers, timelineTracks: tracks }} time={0} selectedLayers={[7]} busy={false} execute={execute} />);
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Clip-Spur" }), { key: "ArrowDown" });
  fireEvent.click(screen.getByRole("option", { name: /Video 2/ }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Clip-Anfang" }), { target: { value: "2" } });
  fireEvent.submit(screen.getByRole("form", { name: "Clip bearbeiten" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("comp.setTimelineTracks", {
    comp: 1, tracks: [{ ...tracks[0], layers: [] }, { ...tracks[1], layers: [7] }], clip: { layer: 7, in: 2 },
  });
});

it("moves a clip with subframe edges without resnapping its timing", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const clip = { id: 7, name: "Audio", type: "Footage", audioOnly: true, in: 0.012, out: 4.26, start: 0, stretch: 100 };
  const tracks = [
    { id: "a1", name: "O-Ton", kind: "audio" as const, layers: [7] },
    { id: "a2", name: "Dialog", kind: "audio" as const, layers: [] },
  ];
  render(<TrackTimeline comp={{ ...comp, layers: [clip], timelineTracks: tracks }} time={0} selectedLayers={[7]} busy={false} execute={execute} />);
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Clip-Spur" }), { key: "ArrowDown" });
  fireEvent.click(screen.getByRole("option", { name: "A2 · Dialog" }));
  fireEvent.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("comp.setTimelineTracks", {
    comp: 1, tracks: [{ ...tracks[0], layers: [] }, { ...tracks[1], layers: [7] }], clip: { layer: 7 },
  });
});

it("cuts track clips at the clicked position and disables dragging in cut mode", () => {
  const execute = vi.fn();
  const onCut = vi.fn();
  const layer = { id: 7, name: "Title", type: "Text", in: 0, out: 5, start: 0, stretch: 100 };
  render(<TrackTimeline comp={{ ...comp, layers: [layer] }} time={0} selectedLayers={[]} busy={false} execute={execute} cutMode onCut={onCut} />);
  const clip = screen.getByRole("button", { name: "Title" });
  const row = clip.parentElement;
  if (!row) throw new Error("Missing clip row");
  vi.spyOn(row, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 500, 40));
  fireEvent.click(clip, { clientX: 350, detail: 1 });
  expect(onCut).toHaveBeenCalledExactlyOnceWith(7, 2.5);
  expect(clip.draggable).toBe(false);
  expect(execute).not.toHaveBeenCalled();
});

it("retains the clip timing input after an engine timing update", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const layer = { id: 7, name: "Title", type: "Text", in: 0, out: 5, start: 0, stretch: 100 };
  const props = { comp: { ...comp, layers: [layer] }, time: 0, selectedLayers: [7], busy: false, execute };
  const { rerender } = render(<TrackTimeline {...props} />);
  const start = screen.getByRole("spinbutton", { name: "Clip-Anfang" });
  start.focus();
  rerender(<TrackTimeline {...props} comp={{ ...comp, layers: [{ ...layer, in: 1 }] }} />);
  expect(screen.getByRole("spinbutton", { name: "Clip-Anfang" })).toBe(start);
  expect(document.activeElement).toBe(start);
  expect(start).toHaveProperty("value", "1");
});


it("allows the final real frame in a fractional-duration track timeline", () => {
  const execute = vi.fn().mockResolvedValue(true);
  render(<TrackTimeline comp={{ ...comp, duration: 5.01 }} time={5} selectedLayers={[]} busy={false} execute={execute} />);
  const slider = screen.getByRole("slider", { name: "Zeitposition" });
  expect(slider.getAttribute("max")).toBe("150");
  expect(slider.getAttribute("aria-valuetext")).toBe("00:00:05:00");
  fireEvent.change(slider, { target: { value: "120" } });
  fireEvent.change(slider, { target: { value: "150" } });
  fireEvent.keyUp(slider, { key: "End" });
  expect(execute).toHaveBeenLastCalledWith("time.set", { time: 5 });
});

function trimmed(edge: "Anfang" | "Ende", from: number, to: number) {
  const execute = vi.fn().mockResolvedValue(true);
  const clip = (id: number, name: string, start: number, end: number) => ({ id, name, type: "Text", in: start, out: end, start, stretch: 100 });
  const layers = [clip(1, "Hook", 0, 1), clip(2, "Grill", 1, 3), clip(3, "Ende", 4, 5)];
  render(<TrackTimeline comp={{ ...comp, layers, timelineTracks: [{ id: "v1", name: "Szenen", kind: "video", layers: [1, 2, 3] }] }} time={0} selectedLayers={[]} busy={false} execute={execute} />);
  const row = screen.getByRole("button", { name: "Grill" }).parentElement;
  if (!row) throw new Error("Missing clip row");
  vi.spyOn(row, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 500, 38));
  const handle = screen.getByRole("slider", { name: `Grill ${edge}` });
  fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: from });
  fireEvent.pointerMove(handle, { pointerId: 1, clientX: to });
  const { left, width } = screen.getByRole("button", { name: "Grill" }).style;
  fireEvent.pointerUp(handle, { pointerId: 1, clientX: to });
  return { execute, handle, left, width };
}

it("shortens a track clip by dragging its edge instead of moving it", () => {
  const { execute, left, width } = trimmed("Ende", 300, 200);
  expect([left, width]).toEqual(["20%", "20%"]);
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [2], out: 2 });
});

it("stops a trimmed edge at the neighbouring clips", () => {
  expect(trimmed("Ende", 300, 480).execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [2], out: 4 });
});

it("never pulls the start over the clip before and trims by keyboard", () => {
  const { execute, handle } = trimmed("Anfang", 100, 20);
  expect(execute).not.toHaveBeenCalled();
  expect([handle.getAttribute("aria-valuemin"), handle.getAttribute("aria-valuenow")]).toEqual(["1", "1"]);
  fireEvent.keyDown(handle, { key: "ArrowRight" });
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [2], in: 1 + 1 / 30 });
});
