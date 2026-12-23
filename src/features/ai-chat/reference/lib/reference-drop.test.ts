import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { droppedReference } from "./reference-drop";

const INSIDE = { x: 1500, y: 300 };

beforeEach(() => {
  document.body.innerHTML = `<aside data-reference-drop="on"></aside>`;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(600, 40, 300, 700));
  vi.stubGlobal("devicePixelRatio", 2);
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

it("takes one video over the chat and converts physical pixels", () => {
  expect(droppedReference(["C:\\Clips\\Reel.MP4"], INSIDE)).toBe("C:\\Clips\\Reel.MP4");
  expect(droppedReference(["/tmp/reel.webm"], { x: 700, y: 300 })).toBeNull();
});

it("reads the logical points macOS and Linux report as they are", () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)");
  expect(droppedReference(["/tmp/reel.webm"], { x: 700, y: 300 })).toBe("/tmp/reel.webm");
  expect(droppedReference(["/tmp/reel.webm"], INSIDE)).toBeNull();
});

it("leaves projects, sounds and several files to the import", () => {
  expect(droppedReference(["/tmp/a.ecproj"], INSIDE)).toBeNull();
  expect(droppedReference(["/tmp/a.wav"], INSIDE)).toBeNull();
  expect(droppedReference(["/tmp/a.mp4", "/tmp/b.mp4"], INSIDE)).toBeNull();
});

it("ignores drops while the chat takes no attachment", () => {
  document.body.innerHTML = `<aside data-reference-drop="off"></aside>`;
  expect(droppedReference(["/tmp/a.mp4"], INSIDE)).toBeNull();
});
