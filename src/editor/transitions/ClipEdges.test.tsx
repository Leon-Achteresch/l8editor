import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import type { TimelineLayer } from "../timeline/types/row";
import { ClipEdges } from "./ClipEdges";
import type { ClipEdge, ClipEdgesProps } from "./types/transitions";

const execute = vi.fn();
const clip: TimelineLayer = { id: 7, name: "Szene", type: "Footage", hasAudio: true, in: 1, out: 5, start: 1, stretch: 100 };
const fade: ClipEdge = { kind: "dissolve", curve: "linear", duration: 1, effective: 1, partner: null };

function view(props: Partial<ClipEdgesProps> = {}) {
  const current = props.clip ?? clip;
  return <MotionProvider><ClipEdges clip={current} start={current.in} end={current.out} duration={10} frameRate={25} reachable busy={false} execute={execute} {...props} /></MotionProvider>;
}

function measured(element: HTMLElement) {
  const area = element.closest(".clip-edges");
  if (!area) throw new Error("Missing clip area");
  vi.spyOn(area, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 400, 20));
  return element;
}

const handle = (name: string) => measured(screen.getByRole("slider", { name }));

beforeEach(() => { execute.mockReset().mockResolvedValue(true); });

it("draws a fade while dragging and saves it once, on whole frames, when released", async () => {
  const { container } = render(view());
  const knob = handle("Szene einblenden (Bild)");
  fireEvent.pointerDown(knob, { pointerId: 1, button: 0, clientX: 100 });
  fireEvent.pointerMove(knob, { pointerId: 1, clientX: 147 });
  expect(container.querySelector(".clip-fade")?.getAttribute("style")).toContain("12%");
  expect(screen.getByRole("status").textContent).toBe("0,48 s · 12 Bilder");
  fireEvent.pointerMove(knob, { pointerId: 1, clientX: 199 });
  expect(execute).not.toHaveBeenCalled();
  await act(async () => { fireEvent.pointerUp(knob, { pointerId: 1, clientX: 199 }); });
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.fade", { layers: [7], in: 1, media: "video" });
  expect(container.querySelector(".clip-fade")).toBeNull();
});

it("offers separate handles for sound, measures the fade-out from the right edge and stops at the other fade", async () => {
  render(view({ clip: { ...clip, audioTransitions: { start: { curve: "smooth", duration: 1, effective: 1, partner: null } } } }));
  const knob = handle("Szene ausblenden (Ton)");
  fireEvent.pointerDown(knob, { pointerId: 1, button: 0, clientX: 500 });
  await act(async () => { fireEvent.pointerUp(knob, { pointerId: 1, clientX: 90 }); });
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.fade", { layers: [7], out: 3, media: "audio" });
});

it("ignores a second pointer and drops the draft when the gesture is cancelled", () => {
  const { container } = render(view());
  const knob = handle("Szene einblenden (Bild)");
  fireEvent.pointerDown(knob, { pointerId: 1, button: 0, clientX: 100 });
  fireEvent.pointerMove(knob, { pointerId: 2, clientX: 300 });
  expect(container.querySelector(".clip-fade")).toBeNull();
  fireEvent.pointerMove(knob, { pointerId: 1, clientX: 300 });
  expect(container.querySelector(".clip-fade")).not.toBeNull();
  fireEvent.pointerCancel(knob, { pointerId: 1 });
  expect(container.querySelector(".clip-fade")).toBeNull();
  expect(execute).not.toHaveBeenCalled();
});

it("changes and removes a fade from the keyboard", async () => {
  render(view({ clip: { ...clip, transitions: { start: fade } } }));
  const knob = handle("Szene einblenden (Bild)");
  await act(async () => { fireEvent.keyDown(knob, { key: "ArrowRight" }); });
  expect(execute).toHaveBeenLastCalledWith("layer.fade", { layers: [7], in: 1.04, media: "video" });
  await act(async () => { fireEvent.keyDown(knob, { key: "ArrowLeft", shiftKey: true }); });
  expect(execute).toHaveBeenLastCalledWith("layer.fade", { layers: [7], in: 0.6, media: "video" });
  await act(async () => { fireEvent.keyDown(knob, { key: "Delete" }); });
  expect(execute).toHaveBeenLastCalledWith("transition.remove", { layers: [7], edge: "start", media: "video" });
});

it("keeps locked clips readable but not editable", () => {
  const { container } = render(view({ clip: { ...clip, switches: { locked: true }, transitions: { start: fade } } }));
  const knob = handle("Szene einblenden (Bild)");
  expect(container.querySelector(".clip-fade")).not.toBeNull();
  expect(knob.getAttribute("aria-disabled")).toBe("true");
  fireEvent.pointerDown(knob, { pointerId: 1, button: 0, clientX: 200 });
  fireEvent.pointerUp(knob, { pointerId: 1, clientX: 300 });
  fireEvent.keyDown(knob, { key: "Delete" });
  expect(execute).not.toHaveBeenCalled();
});

it("shows handles only for media the layer has and hides unused ones until the clip is reached", () => {
  const { rerender } = render(view({ clip: { ...clip, hasAudio: false } }));
  expect(screen.getAllByRole("slider")).toHaveLength(2);
  rerender(view({ clip: { ...clip, audioOnly: true } }));
  expect(screen.getAllByRole("slider").map((element) => element.dataset.medium)).toEqual(["audio", "audio"]);
  rerender(view({ clip: { ...clip, stretch: -100 } }));
  expect(screen.getAllByRole("slider").every((element) => element.dataset.medium === "video")).toBe(true);
  rerender(view({ clip: { ...clip, type: "Camera", hasAudio: false } }));
  expect(screen.queryByRole("slider")).toBeNull();
  rerender(view({ reachable: false }));
  expect(screen.queryByRole("slider")).toBeNull();
  rerender(view({ reachable: false, clip: { ...clip, transitions: { end: fade } } }));
  expect(screen.getAllByRole("slider")).toHaveLength(1);
});

const joined: TimelineLayer = {
  ...clip, hasAudio: false,
  transitions: { start: { kind: "wipe", direction: "left", curve: "smooth", duration: 0.4, effective: 0.4, partner: 6, window: [0.6, 1.4], repeatsFrames: true } },
};

it("places a joined transition across the cut and drags its ends and its position", async () => {
  const { container } = render(view({ clip: joined }));
  const block = container.querySelector<HTMLElement>(".clip-join");
  expect(block?.style.left).toBe("-10%");
  expect(block?.style.width).toBe("20%");
  const end = handle("Wischen am Anfang von Szene, Ende");
  fireEvent.pointerDown(end, { pointerId: 1, button: 0, clientX: 140 });
  await act(async () => { fireEvent.pointerUp(end, { pointerId: 1, clientX: 180 }); });
  expect(execute).toHaveBeenLastCalledWith("transition.edit", { layer: 7, edge: "start", media: "video", before: 0.4, after: 0.8 });
  const body = screen.getByRole("button", { name: "Wischen am Anfang von Szene" });
  fireEvent.pointerDown(body, { pointerId: 1, button: 0, clientX: 100 });
  await act(async () => { fireEvent.pointerUp(body, { pointerId: 1, clientX: 160 }); });
  fireEvent.click(body);
  expect(execute).toHaveBeenLastCalledWith("transition.edit", { layer: 7, edge: "start", media: "video", before: 0, after: 0.8 });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(execute).toHaveBeenCalledTimes(2);
});

it("draws a join once when both clips share a row", () => {
  const out: TimelineLayer = { ...clip, id: 6, transitions: { end: { kind: "wipe", curve: "linear", duration: 0.4, effective: 0.4, partner: 7, window: [4.6, 5.4] } } };
  const { container, rerender } = render(view({ clip: out, rowClips: [out, clip] }));
  expect(container.querySelector(".clip-join")).toBeNull();
  rerender(view({ clip: out }));
  expect(container.querySelector(".clip-join")).not.toBeNull();
});

it("opens the settings on a click, edits each value and removes the transition", async () => {
  const user = userEvent.setup();
  render(view({ clip: joined }));
  await user.click(screen.getByRole("button", { name: "Wischen am Anfang von Szene" }));
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("Zu wenig Material");
  const duration = screen.getByRole("spinbutton");
  const submit = async () => { await act(async () => { fireEvent.submit(duration); }); };
  expect(duration).toHaveProperty("value", "0.8");
  await user.clear(duration);
  await user.type(duration, "1.21");
  await submit();
  expect(execute).toHaveBeenLastCalledWith("transition.edit", { layer: 7, edge: "start", media: "video", duration: 1.2 });
  await user.clear(duration);
  await user.type(duration, "0");
  await submit();
  expect(execute).toHaveBeenCalledTimes(1);
  expect(duration.getAttribute("aria-invalid")).toBe("true");
  await user.click(screen.getByRole("button", { name: "Entfernen" }));
  expect(execute).toHaveBeenLastCalledWith("transition.remove", { layers: [7], edge: "start", media: "video" });
});

it("keeps the focused handle while the first fade is being saved", async () => {
  const { rerender } = render(view());
  const knob = handle("Szene einblenden (Bild)");
  knob.focus();
  await act(async () => { fireEvent.keyDown(knob, { key: "ArrowRight" }); });
  rerender(view({ busy: true }));
  expect(document.activeElement).toBe(knob);
  rerender(view({ clip: { ...clip, transitions: { start: { ...fade, duration: 0.04, effective: 0.04 } } } }));
  expect(document.activeElement).toBe(knob);
});

it("opens the settings from the keyboard right after a drag and returns the focus", async () => {
  const user = userEvent.setup();
  render(view({ clip: joined }));
  const body = measured(screen.getByRole("button", { name: "Wischen am Anfang von Szene" }));
  fireEvent.pointerDown(body, { pointerId: 1, button: 0, clientX: 100 });
  await act(async () => { fireEvent.pointerUp(body, { pointerId: 1, clientX: 120 }); });
  body.focus();
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("dialog")).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(body));
});

it("stops a join at the material and fades of both clips", async () => {
  const { transitions } = joined;
  render(view({ clip: { ...joined, transitions: { start: { curve: "smooth", duration: 0.4, effective: 0.4, partner: 6, window: [0.6, 1.4], ...transitions?.start, limits: [0.6, 1.2] } } } }));
  const start = handle("Wischen am Anfang von Szene, Anfang");
  fireEvent.pointerDown(start, { pointerId: 1, button: 0, clientX: 60 });
  await act(async () => { fireEvent.pointerUp(start, { pointerId: 1, clientX: -900 }); });
  expect(execute).toHaveBeenLastCalledWith("transition.edit", { layer: 7, edge: "start", media: "video", before: 0.6, after: 0.4 });
});

it("lets the clip under a join react while cutting and when the neighbour is locked", () => {
  const { container, rerender } = render(view({ clip: joined, busy: true }));
  expect(container.querySelector(".clip-join")?.getAttribute("data-disabled")).toBe("true");
  const { transitions } = joined;
  rerender(view({ clip: { ...joined, transitions: { start: { curve: "smooth", duration: 0.4, effective: 0.4, partner: 6, window: [0.6, 1.4], ...transitions?.start, partnerLocked: true } } } }));
  expect(container.querySelector(".clip-join")?.getAttribute("data-disabled")).toBe("true");
});
