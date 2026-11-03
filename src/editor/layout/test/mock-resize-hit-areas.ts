import { vi } from "vitest";

const OFFSCREEN_RESIZE_BOUNDARY = 10_000;

export function mockResizeHitAreas() {
  const bounds = HTMLElement.prototype.getBoundingClientRect;
  // JSDOM puts every element at zero; resize handles must not intercept unrelated clicks.
  return vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return this.getAttribute("role") === "separator" ? new DOMRect(OFFSCREEN_RESIZE_BOUNDARY, OFFSCREEN_RESIZE_BOUNDARY, 1, 100) : bounds.call(this);
  });
}
