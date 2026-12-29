import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { KeyframeMarquee } from "../KeyframeMarquee";
import { useKeyframeMarquee } from "./use-keyframe-marquee";

const execute = vi.fn();
const key = { layer: 2, prop: 9, time: 1 };

function Body() {
  const marquee = useKeyframeMarquee({ comp: 1, busy: false, execute });
  return <div data-testid="body" onPointerDown={marquee.begin} onPointerMove={marquee.move} onPointerUp={marquee.end}>
    <div className="layer-info-cell" data-testid="names" />
    <div className="layer-time-cell" data-testid="row"><button type="button" className="keyframe-marker" data-key={JSON.stringify(key)}>K</button></div>
    {marquee.rect && <KeyframeMarquee rect={marquee.rect} />}
  </div>;
}

beforeEach(() => {
  execute.mockReset().mockResolvedValue(true);
  Element.prototype.setPointerCapture = vi.fn();
  render(<Body />);
  vi.spyOn(screen.getByRole("button"), "getBoundingClientRect").mockReturnValue(new DOMRect(45, 45, 10, 10));
});

function draw(from: HTMLElement, x: number, y: number, shiftKey = false) {
  fireEvent.pointerDown(from, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
  fireEvent.pointerMove(screen.getByTestId("body"), { pointerId: 1, clientX: x, clientY: y });
  fireEvent.pointerUp(screen.getByTestId("body"), { pointerId: 1, clientX: x, clientY: y, shiftKey });
}

it.each(["body", "row"])("selects keyframes with a frame started in the empty space of the %s", (start) => {
  draw(screen.getByTestId(start), 10, 10);
  expect(execute).toHaveBeenCalledExactlyOnceWith("keys.select", { comp: 1, keys: [key], timeBase: "layer", selectProperties: true });
});

it("adds with Shift and clears with an empty frame", () => {
  draw(screen.getByTestId("body"), 10, 10, true);
  expect(execute).toHaveBeenLastCalledWith("keys.select", expect.objectContaining({ add: true }));
  draw(screen.getByTestId("body"), 90, 90);
  expect(execute).toHaveBeenLastCalledWith("keys.select", { comp: 1, keys: [], timeBase: "layer" });
});

it("starts neither on a control, nor in the name column, nor on a plain click", () => {
  draw(screen.getByRole("button"), 10, 10);
  draw(screen.getByTestId("names"), 10, 10);
  draw(screen.getByTestId("body"), 101, 101);
  expect(execute).not.toHaveBeenCalled();
});
