import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { repeatedInputGuard } from "../lib/repeated-input";
import { KeyframeMarker } from "./KeyframeMarker";

const execute = vi.fn();
const onSelect = vi.fn();
const onJump = vi.fn();
const WIDTH = 100;

beforeEach(() => {
  execute.mockReset().mockResolvedValue(true);
  onSelect.mockReset();
  onJump.mockReset();
  Element.prototype.setPointerCapture = vi.fn();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, WIDTH, 20));
});

function setup() {
  const drag = { comp: 1, layer: 2, prop: 9, duration: 10, frameRate: 30, selected: true, selection: () => [[1, 2]], disabled: false, execute };
  const marker = (time: number) => <KeyframeMarker key={time} property="Position" time={time} duration={10} incoming="Linear" outgoing="Hold" tooltip="" selected disabled={false} drag={{ ...drag, keyTime: time, time }} onSelect={onSelect} onJump={onJump} />;
  const view = (markers: boolean) => <div className="layer-timeline-body"><div className="layer-property-keys">{markers && <>{marker(1)}{marker(2)}</>}</div></div>;
  const { container, rerender } = render(view(true), { wrapper: ({ children }) => <div {...repeatedInputGuard(() => true)}>{children}</div> });
  return { unmountMarkers: () => rerender(view(false)), root: container.querySelector<HTMLElement>(".layer-timeline-body"), last: screen.getByRole("button", { name: "Position Keyframe bei 2.000 Sekunden" }) };
}

async function drag(element: HTMLElement, distance: number, altKey = false) {
  fireEvent.pointerDown(element, { pointerId: 1, button: 0, clientX: 20 });
  fireEvent.pointerMove(element, { pointerId: 1, clientX: 20 + distance, altKey });
  await act(async () => { fireEvent.pointerUp(element, { pointerId: 1, clientX: 20 + distance, altKey }); });
  fireEvent.click(element, { detail: 1 });
}

it("moves the selected keyframes by dragging without selecting again", async () => {
  const { root, last } = setup();
  await drag(last, 30);
  expect(execute).toHaveBeenCalledExactlyOnceWith("engine.batch", { label: "Move Keyframes", steps: [{ command: "keys.move", params: { delta: 3 } }] });
  expect(onSelect).not.toHaveBeenCalled();
  expect(root?.dataset.keyDrag).toBeUndefined();
});

it("changes the spacing with Alt", async () => {
  const { last } = setup();
  await drag(last, 10, true);
  expect(execute).toHaveBeenCalledExactlyOnceWith("engine.batch", { label: "Move Keyframes", steps: [{ command: "keys.transform", params: { timeScale: 2, timeAnchor: 1 } }] });
});

it("still selects on a plain click", async () => {
  const { last } = setup();
  await drag(last, 1);
  expect(execute).not.toHaveBeenCalled();
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(false);
  expect(onJump).not.toHaveBeenCalled();
  fireEvent.click(last, { detail: 2 });
  fireEvent.doubleClick(last);
  expect(onJump).toHaveBeenCalledOnce();
  expect(onSelect).toHaveBeenCalledOnce();
});

it("selects with the keyboard right after a drag", async () => {
  const { last } = setup();
  await drag(last, 30);
  fireEvent.click(last, { detail: 0 });
  expect(onSelect).toHaveBeenCalled();
});

it("leaves no shifted markers behind when the dragged one disappears", () => {
  const { root, last, unmountMarkers } = setup();
  fireEvent.pointerDown(last, { pointerId: 1, button: 0, clientX: 20 });
  fireEvent.pointerMove(last, { pointerId: 1, clientX: 60 });
  expect(root?.dataset.keyDrag).toBe("selection");
  unmountMarkers();
  expect(root?.dataset.keyDrag).toBeUndefined();
});

it("shows the interpolation of each side", () => {
  const { last } = setup();
  const [incoming, outgoing] = last.querySelectorAll("path");
  expect(incoming.getAttribute("d")).not.toBe(outgoing.getAttribute("d"));
});
