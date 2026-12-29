import { expect, it } from "vitest";
import type { ReferenceVideo, ReferenceWish } from "../types/reference-video";
import { isReferenceText, referenceBlocks, referenceLabel, referenceText } from "./reference-message";

const SHEET = { mediaType: "image/jpeg", data: "QUJD", width: 780, height: 444, times: [0.5, 1], caption: "Bilder 1–2" };
const VIDEO: ReferenceVideo = {
  name: "geheimer-kunde.mp4", width: 1920, height: 1080, duration: 12, start: 0, end: 12, still: false,
  profile: "Format: 1920×1080 quer", sheet: SHEET, detailedSheet: { ...SHEET, data: "REVG", caption: "Bilder 1–16" },
};
const WISH: ReferenceWish = { closeness: "style", variants: 1, images: true };

it("sends the sheet and the profile but never the file name", () => {
  const blocks = referenceBlocks(VIDEO, WISH);
  expect(blocks.map((block) => block.type)).toEqual(["image", "text"]);
  expect(JSON.stringify(blocks)).toContain("1920×1080 quer");
  expect(JSON.stringify(blocks)).not.toContain("geheimer-kunde");
});

it("works from the profile alone without images", () => {
  const blocks = referenceBlocks(VIDEO, { ...WISH, images: false });
  expect(blocks).toHaveLength(1);
  expect(referenceText(VIDEO, { ...WISH, images: false })).toContain("ohne Bilder");
  expect(referenceText(VIDEO, { ...WISH, images: false })).not.toContain(SHEET.caption);
});

it("only rebuilds exactly when asked and names the variants", () => {
  expect(referenceText(VIDEO, WISH)).toContain("nah am Stil");
  expect(referenceText(VIDEO, WISH)).not.toContain("Varianten:");
  expect(referenceText(VIDEO, { ...WISH, closeness: "exact" })).toContain("genau nachbauen");
  expect(referenceText(VIDEO, { ...WISH, variants: 3 })).toContain("Lege 3 eigene Kompositionen an");
});

it("sends more images for an exact rebuild", () => {
  const [image, text] = referenceBlocks(VIDEO, { ...WISH, closeness: "exact" });
  expect(image).toMatchObject({ data: "REVG" });
  expect(text).toMatchObject({ text: expect.stringContaining("Bilder 1–16") });
});

it("recognizes its own text in the history", () => {
  expect(isReferenceText(referenceText(VIDEO, WISH))).toBe(true);
  expect(isReferenceText("Mach das in dem Stil")).toBe(false);
  expect(referenceLabel(referenceText(VIDEO, { ...WISH, variants: 2 }))).toBe("Stilvorlage · Nah am Stil · 2 Varianten");
});

it("keeps the instructions short next to the profile", () => {
  const added = referenceText(VIDEO, { ...WISH, variants: 4 }).length - VIDEO.profile.length;
  expect(added).toBeLessThan(3_600);
});
