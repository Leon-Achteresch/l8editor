import { act } from "@testing-library/react";
import { vi } from "vitest";
import { fakeWebGl } from "../drag/test/fake-webgl";
import type { FakeWebGl } from "../drag/types/fake-webgl";
import type { CanvasEnvironment } from "../types/canvas-environment";

export function stubCanvasEnvironment(): CanvasEnvironment {
  const contexts: FakeWebGl[] = [];
  const known = new WeakMap<HTMLCanvasElement, FakeWebGl>();
  const environment: CanvasEnvironment = {
    contexts, presented: [],
    nextFrame: () => act(() => { for (const callback of frames.splice(0)) callback(performance.now()); }),
    resize: (width, height) => act(() => { size = { width, height }; for (const notify of observers) notify(); }),
  };
  let size = { width: 0, height: 0 };
  const observers = new Set<() => void>();
  let frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal("cancelAnimationFrame", () => { frames = []; });
  vi.stubGlobal("ResizeObserver", class {
    private readonly notify: () => void;
    constructor(callback: () => void) { this.notify = callback; }
    observe(element: Element) { if (element.classList.contains("canvas-viewport")) observers.add(this.notify); }
    unobserve() {}
    disconnect() { observers.delete(this.notify); }
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("canvas-viewport") ? new DOMRect(0, 0, size.width, size.height) : new DOMRect();
  });
  vi.stubGlobal("DOMRect", class {
    constructor(public left = 0, public top = 0, public width = 0, public height = 0) {}
  });
  vi.stubGlobal("ImageData", class {
    constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
  });
  vi.stubGlobal("PointerEvent", class extends MouseEvent {
    readonly pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerId = init.pointerId ?? 1; }
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement, type: string) {
    if (type === "webgl2") {
      const fake = known.get(this) ?? fakeWebGl(this);
      if (!known.has(this)) contexts.push(fake);
      known.set(this, fake);
      return fake.context;
    }
    const putImageData = (image: ImageData) => {
      const dragCanvas = document.querySelector<HTMLCanvasElement>(".drag-canvas");
      environment.presented.push({ image, dragCanvasVisible: dragCanvas !== null && !dragCanvas.hidden });
    };
    return { putImageData } as unknown as CanvasRenderingContext2D;
  });
  return environment;
}
