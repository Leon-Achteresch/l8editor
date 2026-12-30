import { expect, it } from "vitest";
import { halftone } from "./halftone";
import { HALFTONE_PICTURES } from "./halftone-pictures";

it("draws every dot of a picture exactly once and marks one thing with the accent", () => {
  for (const [name, picture] of Object.entries(HALFTONE_PICTURES)) {
    const strokes = halftone(picture, 32, 0);
    expect(strokes.reduce((sum, { path }) => sum + path.split("M").length - 1, 0), name).toBe(32 * 18);
    expect(strokes.some(({ accent }) => accent), name).toBe(true);
    expect(strokes.some(({ accent, width }) => !accent && width > 3), name).toBe(true);
  }
});

it("moves the pictures of the starting points and keeps the horizon still", () => {
  const { horizon, ...moving } = HALFTONE_PICTURES;
  for (const [name, picture] of Object.entries(moving)) expect(halftone(picture, 32, 0.7), name).not.toEqual(halftone(picture, 32, 0));
  expect(halftone(horizon, 32, 0.7)).toEqual(halftone(horizon, 32, 0));
});
