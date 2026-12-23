import { expect, it } from "vitest";
import { curveCommand, curvePath } from "./keyframe-curve";

it("turns the percentages into influences with a full stop at both keyframes", () => {
  expect(curveCommand({ kind: "soft", leave: "80", arrive: "20" })).toEqual({ command: "keys.velocity", params: { outSpeed: 0, outInfluence: 80, inSpeed: 0, inInfluence: 20 } });
  expect(curvePath({ kind: "soft", leave: "75", arrive: "25" })).toBe("M0 120C240 120 240 0 320 0");
});

it("needs no percentages for linear and held keyframes", () => {
  expect(curveCommand({ kind: "hold", leave: "", arrive: "" })).toEqual({ command: "keys.interpolation", params: { interpolation: "hold" } });
});

it.each(["", "0", "101", "-5", "abc"])("rejects %j as influence", (value) => {
  expect(curveCommand({ kind: "soft", leave: value, arrive: "33" })).toBeNull();
});
