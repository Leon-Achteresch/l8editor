import { afterEach, expect, it } from "vitest";
import type { Snapshot } from "@/editor/types/editor";
import { locatePointer } from "./locate-pointer";

const comp = { id: 3, name: "Film", width: 1920, height: 1080, duration: 10, frameRate: 25, layers: [] } satisfies NonNullable<Snapshot["comp"]>;

function box(element: Element | null, left: number, top: number, width: number, height: number) {
  if (!element) throw new Error("Element fehlt");
  element.getBoundingClientRect = () => new DOMRect(left, top, width, height);
}

function find(selector: string) {
  const element = document.querySelector(selector);
  if (!element) throw new Error(selector);
  return element;
}

afterEach(() => { document.body.innerHTML = ""; });

it("turns the pointer into composition pixels, also beside the picture", () => {
  document.body.innerHTML = `<div class="canvas-viewport"><div class="canvas-stage"><i></i></div></div>`;
  box(document.querySelector(".canvas-stage"), 100, 50, 960, 540);
  expect(locatePointer(find("i"), 580, 320, comp)).toEqual({ area: "viewer", x: 960, y: 540 });
  expect(locatePointer(find(".canvas-viewport"), 0, 50, comp)).toEqual({ area: "viewer", x: -200, y: 0 });
});

it("turns the pointer into time and layer in the timeline", () => {
  document.body.innerHTML = `<div class="layer-timeline-content"><div data-clip="42"><b></b></div><em></em><div class="layer-playhead-area"></div></div>`;
  box(document.querySelector(".layer-playhead-area"), 400, 0, 500, 300);
  expect(locatePointer(find("b"), 650, 20, comp)).toEqual({ area: "timeline", time: 5, layer: 42 });
  expect(locatePointer(find("em"), 100, 20, comp)).toEqual({ area: "timeline", time: 0, layer: null });
  expect(locatePointer(find("em"), 5000, 20, comp)).toEqual({ area: "timeline", time: 10, layer: null });
});

it("shares nothing outside of both areas or without a composition", () => {
  document.body.innerHTML = `<p></p><div class="canvas-viewport"><div class="canvas-stage"></div></div>`;
  expect(locatePointer(find("p"), 1, 1, comp)).toBeNull();
  expect(locatePointer(find(".canvas-stage"), 1, 1, comp)).toBeNull();
  expect(locatePointer(find(".canvas-stage"), 1, 1, null)).toBeNull();
  expect(locatePointer(window, 1, 1, comp)).toBeNull();
});
