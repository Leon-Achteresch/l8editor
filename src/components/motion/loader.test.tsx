import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Loader } from "./loader";
import type { LoaderVariant } from "./types/loader";

const variants: LoaderVariant[] = [
  "spinner",
  "dots",
  "bars",
  "dot-matrix",
  "dither",
  "ascii",
  "ascii-line",
  "ascii-braille",
  "ascii-blocks",
  "ascii-bounce",
  "morph",
  "comet",
  "scramble",
  "metaballs",
  "newton",
  "helix",
  "percent",
];
afterEach(() => vi.useRealTimers());

it.each(variants)("renders the %s loader with its accessible status", (variant) => {
  render(<Loader variant={variant} label="Projekt laden" />);
  expect(screen.getByRole("status", { name: "Projekt laden" })).toBeTruthy();
});

it("advances ASCII frames and releases its timer when unmounted", () => {
  vi.useFakeTimers();
  const { unmount } = render(<Loader variant="ascii-line" speed={1} />);
  expect(screen.getByRole("status").textContent).toContain("|");
  act(() => vi.advanceTimersByTime(250));
  expect(screen.getByRole("status").textContent).toContain("/");
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
