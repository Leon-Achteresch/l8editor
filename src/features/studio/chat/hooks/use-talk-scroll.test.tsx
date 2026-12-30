import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useTalkScroll } from "./use-talk-scroll";

let resized: () => void;
let height: number;

function Talk() {
  const { log, column, away, onScroll } = useTalkScroll("chat");
  return <div ref={log} data-testid="log" onScroll={onScroll}><div ref={column}>{away ? "weg" : "am Ende"}</div></div>;
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { constructor(callback: () => void) { resized = callback; } observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(() => height);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
});

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("offers the way down only while there is something below", () => {
  height = 2_000;
  render(<Talk />);
  const log = screen.getByTestId("log");
  act(() => { log.scrollTop = 1_600; log.dispatchEvent(new Event("scroll", { bubbles: true })); });
  act(() => { log.scrollTop = 0; log.dispatchEvent(new Event("scroll", { bubbles: true })); });
  expect(log.textContent).toBe("weg");
  height = 2_400;
  act(() => resized());
  expect(log.textContent).toBe("weg");
  expect(log.scrollTop).toBe(0);
  height = 380;
  act(() => resized());
  expect(log.textContent).toBe("am Ende");
});
