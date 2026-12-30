import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { ClipContextMenu } from "../clips/ClipContextMenu";
import { libraryDrop } from "../effects/lib/library-drop-target";
import { motionEntry } from "../effects/lib/motion-entry";
import { motionPreset } from "../effects/test/motion-preset";
import type { Snapshot } from "../types/editor";
import { SnapTargetsContext } from "./lib/snap-context";
import { TrackTimeline } from "./TrackTimeline";
import type { TimelineLayer } from "./types/row";

const execute = vi.fn();
const original = document.elementFromPoint;
beforeEach(() => { execute.mockReset().mockResolvedValue(true); });
afterEach(() => { document.elementFromPoint = original; });

const clip = (id: number, name: string, start: number, end: number, more: Partial<TimelineLayer> = {}): TimelineLayer => ({ id, name, type: "Footage", in: start, out: end, start, stretch: 100, ...more });
const edge = (name: string) => screen.getByRole("slider", { name });

function show({ selected = [], cut = false, second = {}, snap = [] }: { selected?: number[]; cut?: boolean; second?: Partial<TimelineLayer>; snap?: number[] } = {}) {
  const layers = [clip(1, "Hook", 0, 1), clip(2, "Grill", 1, 3, second), clip(3, "Ende", 4, 5)];
  const comp: NonNullable<Snapshot["comp"]> = { id: 1, name: "Film", width: 64, height: 36, duration: 5, frameRate: 30, layers, timelineTracks: [{ id: "v1", name: "Szenen", kind: "video", layers: [1, 2, 3] }] };
  render(<MotionProvider><SnapTargetsContext value={() => snap}>
    <ClipContextMenu comp={comp} selectedLayers={selected} commands={[]} busy={false} execute={execute} onCommand={vi.fn()}>
      <div><TrackTimeline comp={comp} time={0} selectedLayers={selected} busy={false} execute={execute} cutMode={cut} /></div>
    </ClipContextMenu>
  </SnapTargetsContext></MotionProvider>);
  const row = document.querySelector(".timeline-track-clips");
  if (!row) throw new Error("Missing clip row");
  vi.spyOn(row, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 500, 38));
  return layers;
}

function drag(handle: HTMLElement, from: number, to: number) {
  fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: from });
  fireEvent.pointerMove(handle, { pointerId: 1, clientX: to });
  fireEvent.pointerUp(handle, { pointerId: 1, clientX: to });
  fireEvent.click(handle);
}

it("selects the clip when its edge is clicked, also into a multiple selection", () => {
  show({ selected: [1] });
  drag(edge("Grill Ende"), 299, 299);
  expect(execute).toHaveBeenLastCalledWith("layer.select", { layers: [2] });
  fireEvent.click(edge("Grill Anfang"), { ctrlKey: true });
  expect(execute).toHaveBeenLastCalledWith("layer.select", { layers: [1, 2] });
  expect(execute).toHaveBeenCalledTimes(2);
});

it("trims only the pulled clip of a multiple selection and keeps the selection", () => {
  show({ selected: [1, 2, 3] });
  drag(edge("Grill Ende"), 300, 250);
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timing", { layers: [2], out: 2.5 });
});

it("opens the menu of the clip on its edge", () => {
  show();
  fireEvent.contextMenu(edge("Grill Anfang"));
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.select", { layers: [2] });
  expect(screen.getByRole("menuitem", { name: "Sperren" })).toBeTruthy();
});

it("takes an effect dropped on the edge for the whole clip", () => {
  const layers = show();
  const area = edge("Grill Ende").parentElement;
  if (!area) throw new Error("Missing handle area");
  vi.spyOn(area, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 200, 30));
  document.elementFromPoint = () => edge("Grill Ende");
  const drop = libraryDrop(motionEntry(motionPreset({ id: "popIn", name: "Pop", category: "Einblenden" })), 0, 0, { projectGeneration: 1, comp: 1, width: 64, height: 36, busy: false, layers, selected: [], viewer: [], execute });
  expect(drop).toMatchObject({ accepted: true, layers: [{ id: 2 }], target: { box: { width: 200 } } });
});

it("offers the fades as soon as the pointer reaches the edge and keeps them above it", () => {
  show();
  expect(screen.queryByRole("slider", { name: "Grill ausblenden (Bild)" })).toBeNull();
  fireEvent.pointerEnter(edge("Grill Ende").parentElement ?? document.body);
  const fade = edge("Grill ausblenden (Bild)");
  expect(edge("Grill Ende").compareDocumentPosition(fade) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("snaps a pulled edge and never beyond the next clip", async () => {
  show({ snap: [2.5, 4.05] });
  drag(edge("Grill Ende"), 300, 252);
  expect(execute).toHaveBeenLastCalledWith("layer.timing", { layers: [2], out: 2.5 });
  await act(async () => {});
  drag(edge("Grill Ende"), 300, 402);
  expect(execute).toHaveBeenLastCalledWith("layer.timing", { layers: [2], out: 4 });
});

it("leaves a locked clip alone", () => {
  show({ second: { switches: { locked: true } as TimelineLayer["switches"] } });
  expect(edge("Grill Ende").getAttribute("aria-disabled")).toBe("true");
  fireEvent.pointerDown(edge("Grill Ende"), { pointerId: 1, button: 0, clientX: 300 });
  fireEvent.pointerUp(edge("Grill Ende"), { pointerId: 1, clientX: 200 });
  fireEvent.keyDown(edge("Grill Ende"), { key: "ArrowLeft" });
  expect(execute).not.toHaveBeenCalled();
});

it("gives the whole clip to the cut tool", () => {
  show({ cut: true });
  expect(screen.getByRole("button", { name: "Grill" })).toBeTruthy();
  expect(screen.queryByRole("slider", { name: "Grill Ende" })).toBeNull();
});
