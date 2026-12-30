import { useRef } from "react";
import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { usePicturePin } from "./use-picture-pin";

const onPin = vi.fn();
const onCanvas = vi.fn();

function Picture({ active }: { active: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const { handlers } = usePicturePin(root, { comp: 1, shown: true, active, width: 1920, height: 1080, onPin });
  return <div ref={root} {...handlers}><div className="canvas-viewport" onPointerDown={onCanvas}><div className="canvas-stage" data-testid="stage" /></div><p>Leiste</p></div>;
}

it("turns a press into composition pixels only while a note is open", () => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 50, 400, 200));
  const { rerender } = render(<Picture active={false} />);
  fireEvent.pointerDown(screen.getByTestId("stage"), { clientX: 200, clientY: 100 });
  expect(onPin).not.toHaveBeenCalled();
  expect(onCanvas).toHaveBeenCalledOnce();
  rerender(<Picture active />);
  fireEvent.pointerDown(screen.getByTestId("stage"), { clientX: 200, clientY: 100 });
  expect(onPin).toHaveBeenCalledExactlyOnceWith({ x: 480, y: 270 });
  fireEvent.pointerDown(screen.getByTestId("stage"), { clientX: 90, clientY: 100 });
  fireEvent.pointerDown(screen.getByText("Leiste"), { clientX: 200, clientY: 100 });
  expect(onPin).toHaveBeenCalledOnce();
  expect(onCanvas).toHaveBeenCalledOnce();
  const press = createEvent.mouseDown(screen.getByTestId("stage"));
  fireEvent(screen.getByTestId("stage"), press);
  expect(press.defaultPrevented).toBe(true);
});
