import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TimelineScrubber } from "./TimelineScrubber";

beforeEach(() => {
  vi.stubGlobal("PointerEvent", class extends MouseEvent {
    pointerId: number;
    constructor(type: string, options: PointerEventInit = {}) { super(type, options); this.pointerId = options.pointerId ?? 0; }
  });
});
afterEach(() => vi.unstubAllGlobals());

function setup() {
  const scrub = { seek: vi.fn(), commit: vi.fn().mockResolvedValue(true), cancel: vi.fn() };
  const onDraft = vi.fn();
  const execute = vi.fn();
  const view = render(<TimelineScrubber duration={5} frameRate={30} position={1} disabled={false} execute={execute} onDraft={onDraft} scrub={scrub} />);
  return { ...view, scrub, onDraft, execute, slider: screen.getByRole("slider", { name: "Zeitposition" }) };
}
it("previews every input and commits once on pointer release, keeping the draft until completion", async () => {
  const { scrub, slider, onDraft, execute } = setup();
  let finish: (success: boolean) => void = () => {};
  scrub.commit.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  fireEvent.change(slider, { target: { value: "60" } });
  expect(scrub.seek).toHaveBeenCalledWith(2);
  fireEvent.pointerUp(slider);
  fireEvent.lostPointerCapture(slider);
  fireEvent.blur(slider);
  expect(scrub.commit).toHaveBeenCalledExactlyOnceWith(2);
  expect(onDraft).toHaveBeenLastCalledWith(2);
  finish(true);
  await waitFor(() => expect(onDraft).toHaveBeenLastCalledWith(null));
  expect(execute).not.toHaveBeenCalled();
});
it("supports repeated keyboard input and commits on key release or focus loss", () => {
  const { scrub, slider } = setup();
  fireEvent.change(slider, { target: { value: "60" } });
  fireEvent.change(slider, { target: { value: "90" } });
  fireEvent.keyUp(slider, { key: "ArrowRight" });
  fireEvent.blur(slider);
  expect(scrub.seek).toHaveBeenCalledTimes(2);
  expect(scrub.commit).toHaveBeenCalledExactlyOnceWith(3);
  fireEvent.change(slider, { target: { value: "120" } });
  fireEvent.blur(slider);
  expect(scrub.commit).toHaveBeenLastCalledWith(4);
});
it.each(["escape", "pointercancel"])("cancels %s without committing and ignores later release", (method) => {
  const { scrub, slider, onDraft } = setup();
  fireEvent.change(slider, { target: { value: "60" } });
  if (method === "escape") fireEvent.keyDown(slider, { key: "Escape" });
  else fireEvent.pointerCancel(slider);
  fireEvent.pointerUp(slider);
  expect(scrub.cancel).toHaveBeenCalledOnce();
  expect(scrub.commit).not.toHaveBeenCalled();
  expect(onDraft).toHaveBeenLastCalledWith(null);
});
it("captures pointer movement and cancels a draft on unmount", () => {
  const { scrub, slider, unmount } = setup();
  const capture = vi.fn();
  Object.defineProperty(slider, "setPointerCapture", { value: capture });
  fireEvent.pointerDown(slider, { pointerId: 1 });
  expect(capture).toHaveBeenCalledOnce();
  fireEvent.change(slider, { target: { value: "60" } });
  unmount();
  expect(scrub.cancel).toHaveBeenCalledOnce();
});

it("scrubs continuously with the left button held, captures outside moves and commits the final frame", () => {
  const { scrub, slider } = setup();
  Object.defineProperty(slider, "setPointerCapture", { value: vi.fn() });
  vi.spyOn(slider, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 500, 30));
  fireEvent.pointerDown(slider, { button: 2, pointerId: 2, clientX: 300 });
  expect(scrub.seek).not.toHaveBeenCalled();
  fireEvent.pointerDown(slider, { button: 0, buttons: 1, pointerId: 1, clientX: 200 });
  expect(scrub.seek).toHaveBeenLastCalledWith(1);
  fireEvent.pointerMove(slider, { buttons: 1, pointerId: 1, clientX: 350 });
  expect(scrub.seek).toHaveBeenLastCalledWith(2.5);
  expect(scrub.commit).not.toHaveBeenCalled();
  fireEvent.pointerMove(slider, { buttons: 1, pointerId: 9, clientX: 900 });
  expect(scrub.seek).toHaveBeenLastCalledWith(2.5);
  fireEvent.pointerMove(slider, { buttons: 1, pointerId: 1, clientX: 900 });
  expect(scrub.seek).toHaveBeenLastCalledWith(149 / 30);
  fireEvent.pointerUp(slider, { pointerId: 1, clientX: -50 });
  expect(scrub.commit).toHaveBeenCalledExactlyOnceWith(0);
  fireEvent.lostPointerCapture(slider, { pointerId: 1 });
  expect(scrub.commit).toHaveBeenCalledOnce();
});


it("uses integer frames at NTSC boundaries and announces timecode", () => {
  const frameRate = 30000 / 1001;
  const onDraft = vi.fn();
  render(<TimelineScrubber duration={8991 / frameRate} frameRate={frameRate} position={8989 / frameRate} disabled={false} execute={vi.fn().mockResolvedValue(true)} onDraft={onDraft} />);
  const slider = screen.getByRole("slider", { name: "Zeitposition" });
  expect(slider.getAttribute("max")).toBe("8990");
  expect(slider.getAttribute("step")).toBe("1");
  expect(slider.getAttribute("aria-valuetext")).toBe("00:04:59:19");
  fireEvent.change(slider, { target: { value: "8990" } });
  expect(onDraft).toHaveBeenLastCalledWith(8990 / frameRate);
});

it("hands the keyboard back to the timeline after a click so shortcuts keep working", () => {
  const scrub = { seek: vi.fn(), commit: vi.fn().mockResolvedValue(true), cancel: vi.fn() };
  render(<div className="timeline-workspace" tabIndex={-1}><TimelineScrubber duration={5} frameRate={30} position={1} disabled={false} execute={vi.fn()} onDraft={vi.fn()} scrub={scrub} /></div>);
  const slider = screen.getByRole("slider", { name: "Zeitposition" });
  slider.focus();
  fireEvent.change(slider, { target: { value: "60" } });
  fireEvent.pointerUp(slider);
  expect(document.activeElement).toBe(slider.closest(".timeline-workspace"));
  expect(scrub.commit).toHaveBeenCalledExactlyOnceWith(2);
});
