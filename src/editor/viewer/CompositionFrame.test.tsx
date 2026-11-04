import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CompositionFrame } from "./CompositionFrame";

afterEach(() => vi.unstubAllGlobals());

it("keeps legacy preview images accessible", () => {
  render(<CompositionFrame frame="data:image/png;base64,preview" />);
  expect(screen.getByRole("img", { name: "Kompositionsvorschau" }).tagName).toBe("IMG");
});

it("presents raw pixels before paint without decoding an image", () => {
  const putImageData = vi.fn();
  // JSDOM has no 2D context; implement the API this renderer exercises.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ({ putImageData } as unknown as CanvasRenderingContext2D));
  vi.stubGlobal("ImageData", class {
    constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
  });
  const frame = { width: 2, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]) };
  const { rerender } = render(<CompositionFrame frame="data:image/png;base64,broken" />);
  fireEvent.error(screen.getByRole("img", { name: "Kompositionsvorschau" }));
  rerender(<CompositionFrame frame={frame} />);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("img", { name: "Kompositionsvorschau" }).tagName).toBe("CANVAS");
  expect(putImageData).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(frame), 0, 0);
  rerender(<CompositionFrame frame={frame} />);
  expect(putImageData).toHaveBeenCalledTimes(1);
  const next = { ...frame, data: new Uint8ClampedArray(8).fill(255) };
  rerender(<CompositionFrame frame={next} />);
  expect(putImageData).toHaveBeenLastCalledWith(expect.objectContaining(next), 0, 0);
});


it("reports a failed PNG decode and recovers when the image source changes", () => {
  const { rerender } = render(<CompositionFrame frame="data:image/png;base64,broken" />);
  fireEvent.error(screen.getByRole("img", { name: "Kompositionsvorschau" }));
  expect(screen.getByRole("alert").textContent).toContain("Vorschau konnte nicht geladen werden");
  expect(screen.queryByRole("img")).toBeNull();
  rerender(<CompositionFrame frame="data:image/png;base64,valid" />);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("img", { name: "Kompositionsvorschau" })).toHaveProperty("src", "data:image/png;base64,valid");
});
