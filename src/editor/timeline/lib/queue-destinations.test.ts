import { expect, it } from "vitest";
import { queueDestinations } from "./queue-destinations";

it("keeps filenames and output tokens while moving selected primary outputs", () => {
  const items = [{ id: 1, outputPath: "/old/intro_[####].png" }, { id: 2, outputPath: "/old/outro.mp4" }];
  expect(queueDestinations(items, [1], "/delivery/")).toEqual([{ item: 1, path: "/delivery/intro_[####].png" }]);
  expect(items[0].outputPath).toBe("/old/intro_[####].png");
  expect(queueDestinations([{ id: 1, outputPath: "C:\\old\\film.mp4" }], [1], "D:\\delivery\\")).toEqual([{ item: 1, path: "D:\\delivery\\film.mp4" }]);
});

it("rejects missing filenames, changed selections, relative folders and collisions", () => {
  expect(() => queueDestinations([{ id: 1, outputPath: null }], [1], "/out")).toThrow("Dateiname");
  expect(() => queueDestinations([], [1], "/out")).toThrow("geändert");
  expect(() => queueDestinations([], [1], "relative")).toThrow("absoluten");
  expect(() => queueDestinations([{ id: 1, outputPath: "/a/same.mp4" }, { id: 2, outputPath: "/b/same.mp4" }], [1, 2], "/out")).toThrow("Zielpfad");
  expect(() => queueDestinations([{ id: 1, outputPath: "/a/same.mp4" }, { id: 2, outputPath: "/out/same.mp4" }], [1], "/out")).toThrow("Zielpfad");
});
