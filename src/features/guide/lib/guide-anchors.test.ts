// @vitest-environment node
import { expect, it } from "vitest";
import { anchorInfo, GUIDE_ANCHOR_IDS, propertyAnchor } from "./guide-anchors";

const sources = import.meta.glob<string>(["/src/**/*.{ts,tsx}", "!/src/features/guide/**", "!**/*.test.*"], { query: "?raw", import: "default", eager: true });

const SHARED = new Map<string, string[]>([
  ["motion.", ["fade", "rise", "slide", "pop"]],
]);
const FROM_PATH = GUIDE_ANCHOR_IDS.filter((id) => id.startsWith("property.") || id === "inspector.transform" || id === "inspector.text");

function uses(id: string) {
  const literal = new RegExp(`"${id.replaceAll(".", "\\.")}"`, "g");
  return Object.entries(sources).flatMap(([path, source]) => [...source.matchAll(literal)].map(() => path));
}

it("attaches every anchor to exactly one control", () => {
  const generated = [...SHARED].flatMap(([prefix, names]) => names.map((name) => prefix + name));
  const literal = GUIDE_ANCHOR_IDS.filter((id) => !generated.includes(id) && !FROM_PATH.includes(id));
  expect(literal.map((id) => [id, uses(id).length]).filter(([, count]) => count !== 1), "Every anchor needs one control and every control one anchor").toEqual([]);
  expect(Object.values(sources).filter((source) => source.includes("guideAnchor(`motion.${preset}`)"))).toHaveLength(1);
});

it("derives property anchors only from known property paths", () => {
  const paths = ["text/sourceText", "transform/position", "transform/scale", "transform/rotation", "transform/opacity"];
  const derived = paths.flatMap((path) => (["value", "key", "apply"] as const).map((part) => propertyAnchor(path, part)["data-guide"])).filter(Boolean);
  expect(new Set(derived)).toEqual(new Set(GUIDE_ANCHOR_IDS.filter((id) => id.startsWith("property."))));
  expect(derived).toHaveLength(new Set(derived).size);
  expect(propertyAnchor("transform/anchor", "value")).toEqual({});
});

it("leads every hidden anchor back to one that is always visible", () => {
  const depth = (id: (typeof GUIDE_ANCHOR_IDS)[number], seen: string[] = []): number => {
    expect(seen).not.toContain(id);
    const { via } = anchorInfo(id);
    return via.length ? 1 + Math.max(...via.map((opener) => depth(opener, [...seen, id]))) : 0;
  };
  for (const id of GUIDE_ANCHOR_IDS) expect(depth(id)).toBeLessThanOrEqual(4);
});
