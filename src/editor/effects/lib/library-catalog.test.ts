import { describe, expect, it } from "vitest";
import { createLibraryCatalog } from "./library-catalog";
import { motionPreset } from "../test/motion-preset";
import type { LibraryEntry, LibraryFilter, LibraryPreferences } from "../types/effect-library";

const entries: LibraryEntry[] = [
  { key: "ambient", id: "blur.ambient", name: "Ambient", category: "Blur", kind: "effect" },
  { key: "soft", id: "soft", name: "Soft Blur", category: "Focus", kind: "effect" },
  { key: "glow", id: "/User/Straße/Glühen.ecpreset", name: "Glühen", category: "Eigene Startwerte", kind: "effectValues", description: "Soft blur with warmth" },
  { key: "shift", id: "shift", name: "Blur Shift", category: "Focus", kind: "preset" },
  { key: "blur", id: "focus.blur", name: "Blur", category: "Focus", kind: "effect" },
];
const catalog = createLibraryCatalog(entries);
const preferences: LibraryPreferences = { favorites: ["ambient", "blur", "glow"], recent: ["ambient", "gone", "soft", "blur", "ambient"] };
function results(search: string, filters: Partial<LibraryFilter> = {}) {
  return catalog.search({ category: "", collection: "all", search, ...filters }, preferences).map(entry => entry.key);
}

describe("effect library search", () => {
  it("prioritizes exact names, prefixes and other name matches ahead of metadata", () => {
    expect(results(" BLUR ")).toEqual(["blur", "shift", "soft", "ambient", "glow"]);
    expect(results("blur    soft")).toEqual(["soft", "glow"]);
    expect(results("warmth blur")).toEqual(["glow"]);
    expect(results("blur absent")).toEqual([]);
  });

  it("finds local names and literal paths with alternate case and accents", () => {
    expect(results("gluhen")).toEqual(["glow"]);
    expect(results("/user/strasse/gluhen.ecpreset")).toEqual(["glow"]);
    expect(results("focus.blur")).toEqual(["blur"]);
  });

  it("preserves category, favorites, recency and alphabetical browsing", () => {
    expect(results("")).toEqual(["ambient", "blur", "shift", "glow", "soft"]);
    expect(results("blur", { category: "Focus" })).toEqual(["blur", "shift", "soft"]);
    expect(results("blur", { collection: "favorites" })).toEqual(["blur", "ambient", "glow"]);
    expect(results("blur", { collection: "recent" })).toEqual(["ambient", "soft", "blur"]);
  });

  it("finds umlauts spelled out, original names and keywords and keeps the curated preset order", () => {
    const presets = createLibraryCatalog([
      { key: "zoom", id: "zoomIn", name: "Zähler", category: "Text", kind: "preset", keywords: "counter hochzählen", motion: motionPreset({ id: "zoomIn", name: "Zähler", category: "Text" }) },
      { key: "blur", id: "blurIn", name: "Blur-In", original: "Focus", category: "Einblenden", kind: "preset", motion: motionPreset({ id: "blurIn", name: "Blur-In", category: "Einblenden" }) },
    ]);
    const find = (search: string) => presets.search({ search, category: "", collection: "all" }, { favorites: [], recent: [] }).map((entry) => entry.key);
    expect(find("zaehler")).toEqual(["zoom"]);
    expect(find("zahler")).toEqual(["zoom"]);
    expect(find("counter")).toEqual(["zoom"]);
    expect(find("focus")).toEqual(["blur"]);
    expect(find("")).toEqual(["zoom", "blur"]);
    expect(presets.categories).toEqual(["Text", "Einblenden"]);
  });
});
