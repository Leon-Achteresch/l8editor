import { cleanup, configure } from "@testing-library/react";
import { afterAll, afterEach, vi } from "vitest";
import { loadPropertyTexts } from "@/editor/inspector/lib/property-texts";
import { trackPageTimers } from "./page-timers";

configure({ asyncUtilTimeout: 5_000 });
await loadPropertyTexts();

vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

if (typeof window !== "undefined") {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  // JSDOM has no layout observer; Radix tooltips need it for positioning.
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.requestIdleCallback = (work) => { work({ didTimeout: false, timeRemaining: () => 50 }); return 0; };
  window.cancelIdleCallback = () => {};
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
}

afterEach(() => {
  cleanup();
  if (typeof localStorage !== "undefined") localStorage.clear();
  vi.useRealTimers();
});

afterAll(trackPageTimers());
