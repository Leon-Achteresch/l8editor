import { expect, it } from "vitest";
import type { MaskGrip, MaskShape } from "../types/mask";
import { nearestSpot, outline, reshape, shapeBounds } from "./mask-shape";

const still = { shift: false, alt: false };
const square: MaskShape = { vertices: [[0, 0], [100, 0], [100, 100], [0, 100]], in_tangents: [[0, 0], [0, 0], [0, 0], [0, 0]], out_tangents: [[0, 0], [0, 0], [0, 0], [0, 0]], closed: true, feather: [{ segment: 1 }] };
const pull = (grip: MaskGrip, to: [number, number], keys = {}, shape = square) => reshape(shape, grip, { from: [0, 0], to, ...still, ...keys });

it("moves only the grabbed points and keeps everything else", () => {
  const moved = pull({ kind: "points", indexes: [1, 2], pressed: 1 }, [10, 5]);
  expect(moved.vertices).toEqual([[0, 0], [110, 5], [110, 105], [0, 100]]);
  expect(moved.feather).toBe(square.feather);
  expect(pull({ kind: "points", indexes: [0], pressed: 0 }, [10, 5], { shift: true }).vertices[0]).toEqual([10, 0]);
});

it("moves the whole mask", () => {
  expect(shapeBounds(pull({ kind: "move" }, [-20, 30]))).toEqual({ left: -20, top: 30, right: 80, bottom: 130 });
});

it("scales from the opposite corner and keeps the proportions unless Shift is held", () => {
  const grip: MaskGrip = { kind: "scale", corner: [100, 100], anchor: [0, 0] };
  expect(shapeBounds(pull(grip, [100, 100]))).toEqual({ left: 0, top: 0, right: 200, bottom: 200 });
  expect(shapeBounds(pull(grip, [50, 0], { shift: true }))).toEqual({ left: 0, top: 0, right: 150, bottom: 100 });
});

it("mirrors the opposite handle at its own length and breaks the pair with Alt", () => {
  const smooth = { ...square, in_tangents: [[-20, 0], [0, 0], [0, 0], [0, 0]], out_tangents: [[10, 0], [0, 0], [0, 0], [0, 0]] } satisfies MaskShape;
  const turned = pull({ kind: "tangent", index: 0, side: "out" }, [-10, 30], {}, smooth);
  expect(turned.out_tangents[0]).toEqual([0, 30]);
  expect(turned.in_tangents[0].map((value) => value + 0)).toEqual([0, -20]);
  expect(pull({ kind: "tangent", index: 0, side: "out" }, [-10, 30], { alt: true }, smooth).in_tangents[0]).toEqual([-20, 0]);
});

it("finds the spot on the outline, also on the closing segment", () => {
  expect(nearestSpot(square, [100, 25])).toMatchObject({ segment: 1 });
  expect(nearestSpot(square, [-4, 50])).toMatchObject({ segment: 3, t: 0.5, distance: 4 });
  expect(nearestSpot({ ...square, closed: false }, [-4, 50])?.segment).not.toBe(3);
});

it("draws the outline in canvas coordinates", () => {
  expect(outline({ ...square, vertices: [[0, 0], [10, 0]], closed: false }, ([x, y]) => [x * 2, y + 1])).toBe("M0 1C0 1 20 1 20 1");
});
