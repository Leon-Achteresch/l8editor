import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EMPTY_DRAFT, readDrafts, storeDrafts } from "./studio-drafts";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it("keeps drafts per chat over a restart and forgets empty ones", () => {
  storeDrafts({ a: { ...EMPTY_DRAFT, text: "Weiter so", files: ["C:/a.mp4"] }, b: EMPTY_DRAFT });
  expect(readDrafts()).toEqual({ a: { ...EMPTY_DRAFT, text: "Weiter so", files: ["C:/a.mp4"] } });
});

it("keeps the text when the images are too big to store", () => {
  const write = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
    if (value.length > 400) throw new DOMException("voll", "QuotaExceededError");
    write.call(this, key, value);
  });
  storeDrafts({ a: { ...EMPTY_DRAFT, text: "Text bleibt", images: [{ type: "image", media_type: "image/jpeg", data: "x".repeat(500) }] } });
  expect(readDrafts().a).toMatchObject({ text: "Text bleibt", images: [] });
});

it("starts empty when the stored drafts are broken", () => {
  localStorage.setItem("l8editor:studio-drafts", "{kaputt");
  expect(readDrafts()).toEqual({});
});
