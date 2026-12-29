import { expect, it } from "vitest";
import { containsUid, groupAddedAfter, highestUid } from "./reveal-group";
import type { PropertyGroup, PropertyNode } from "../types/properties";

const group = (uid: number, path: string, children: PropertyNode[] = []): PropertyGroup => ({ uid, path, name: path, children });
const old = group(10, "effects/#1", [group(11, "effects/#1/options")]);
const tree = (effects: PropertyGroup[], animators: PropertyGroup[] = []) => group(1, "", [
  group(2, "text", [group(3, "text/pathOptions"), group(4, "text/animators", animators)]), group(5, "masks"), group(6, "effects", effects), group(7, "transform"),
]);

it("finds the effect that was added last, not one of its inner groups", () => {
  expect(highestUid(tree([old]))).toBe(11);
  expect(groupAddedAfter(tree([old, group(12, "effects/#2", [group(13, "effects/#2/options")])]), 11)).toBe(12);
  expect(groupAddedAfter(tree([group(12, "effects/#1"), old]), 11)).toBe(12);
});

it("finds an added text animator wherever it sits and falls back to the transform group", () => {
  expect(groupAddedAfter(tree([old], [group(14, "text/animators/animator", [group(15, "text/animators/animator/selectors")])]), 11)).toBe(14);
  expect(groupAddedAfter(tree([old]), 11)).toBe(7);
});

it("finds the effect of a layer that is new itself, or its transform group", () => {
  expect(groupAddedAfter(tree([old]), 0)).toBe(10);
  expect(groupAddedAfter(tree([]), 0)).toBe(7);
});

it("knows which groups lead to a node", () => {
  expect(containsUid(tree([old]), 11)).toBe(true);
  expect(containsUid(group(7, "transform"), 11)).toBe(false);
});
