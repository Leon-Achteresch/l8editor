import { afterEach, expect, it, vi } from "vitest";
import { editorLayoutStorage } from "./editor-layout-storage";

afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

it.each(["{", "[]", "{}", '{"main":-20,"side":120}', '{"main":0,"side":0}', '{"main":50,"side":"wide"}'])("ignores unusable saved layout %s", (value) => {
  localStorage.setItem("invalid-layout", value);
  expect(editorLayoutStorage.getItem("invalid-layout")).toBeNull();
});

it("reads valid proportions including a collapsed pane", () => {
  const value = '{"main":100,"side":0}';
  localStorage.setItem("valid-layout", value);
  expect(editorLayoutStorage.getItem("valid-layout")).toBe(value);
});

it("keeps the resized layout usable when persistence is unavailable", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Quota exceeded", "QuotaExceededError"); });
  const value = '{"main":70,"side":30}';
  expect(() => editorLayoutStorage.setItem("quota-layout", value)).not.toThrow();
  expect(editorLayoutStorage.getItem("quota-layout")).toBe(value);
});
