import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useSnapTargets } from "./use-snap-targets";
import type { Snapshot } from "../../types/editor";

const clip = (id: number, start: number, end: number) => ({ id, name: `${id}`, type: "Footage", in: start, out: end, start: 0, stretch: 100 });
const comp: NonNullable<Snapshot["comp"]> = {
  id: 1, name: "Film", width: 64, height: 36, duration: 20, frameRate: 30, clipGroups: [[1, 4]],
  markers: [{ index: 0, time: 7.5, duration: 0, comment: "", label: "Red" }], layers: [clip(1, 0, 2), clip(2, 5, 6), clip(3, 12, 14), clip(4, 2, 3)],
};

it("offers markers and every clip that does not move along", () => {
  const { result } = renderHook(() => useSnapTargets(comp, 9));
  expect(result.current([1, 3])).toEqual([0, 20, 9, 7.5, 5, 6]);
  expect(result.current([1], false)).toEqual([0, 20, 9, 7.5, 5, 6, 12, 14, 2, 3]);
});
