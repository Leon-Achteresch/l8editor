import { expect, it } from "vitest";
import { trimHandleStyle } from "./trim-handle";

const SIZE = 8;
const INSIDE = 4;

function pixels(css: string, width: number) {
  const source = css.replaceAll("var(--trim-handle-size)", String(SIZE)).replaceAll("var(--trim-handle-inside)", String(INSIDE))
    .replace(/([\d.]+)%/g, (_, percent: string) => String(Number(percent) * width / 100)).replaceAll("px", "").replaceAll("calc", "");
  const run = new Function("clamp", "min", `return ${source}`) as (clamp: (low: number, value: number, high: number) => number, min: typeof Math.min) => number;
  return run((low, value, high) => Math.max(low, Math.min(value, high)), Math.min);
}

function handles(start: number, end: number, duration: number, width: number) {
  return (["in", "out"] as const).map((edge) => {
    const { left, right } = trimHandleStyle(edge, start, end, duration);
    return { left: pixels(left, width), right: width - pixels(right, width) };
  });
}

it("lets the visible clip edge be grabbed from both sides", () => {
  const [first, last] = handles(2, 6, 10, 1000);
  expect(first).toEqual({ left: 192, right: 204 });
  expect(last).toEqual({ left: 596, right: 608 });
});

it.each([[0, 1 / 30], [5, 5 + 1 / 30], [10 - 1 / 30, 10], [0, 10]])("keeps both handles usable, separate and inside for %f to %f", (start, end) => {
  const [first, last] = handles(start, end, 10, 580);
  for (const handle of [first, last]) {
    expect(handle.right - handle.left).toBeGreaterThanOrEqual(SIZE - 0.001);
    expect(handle.left).toBeGreaterThanOrEqual(0);
    expect(handle.right).toBeLessThanOrEqual(580);
  }
  expect(first.right).toBeLessThanOrEqual(last.left + 0.001);
});
