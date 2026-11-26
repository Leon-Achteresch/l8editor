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

it("preserves literal backslashes in POSIX directory and file names", () => {
  const items = [{ id: 1, outputPath: "/old/cut\\intro.mov" }];
  expect(queueDestinations(items, [1], "/new\\")).toEqual([{ item: 1, path: "/new\\/cut\\intro.mov" }]);
  expect(() => queueDestinations(items, [1], "C:/new")).toThrow("Dateiname");
});

it("detects a Windows collision even when the destination uses forward slashes", () => {
  const items = [{ id: 1, outputPath: "/old/Intro.mov" }, { id: 2, outputPath: "c:\\NEW\\INTRO.mov" }];
  expect(() => queueDestinations(items, [1], "C:/new/")).toThrow("Zielpfad");
});

it("distinguishes literal POSIX folders that differ by a final space", () => {
  const items = [{ id: 1, outputPath: "/source/Intro.mp4" }, { id: 2, outputPath: "/out/Intro.mp4" }];
  expect(queueDestinations(items, [1], "/out ")).toEqual([{ item: 1, path: "/out /Intro.mp4" }]);
  expect(() => queueDestinations(items, [1], "/out")).toThrow("Zielpfad");
});

it.each(["nUl.mp4", "AUX.cut.2.mov", "LPT².wav", "com1 .v2.mp4", "Text:Intro.mov", "Shot?.mp4", "Trailer."])(
  "rejects %s when moving to a Windows folder and keeps it for a POSIX destination", filename => {
    const items = [{ id: 1, outputPath: `/source/${filename}` }];
    expect(() => queueDestinations(items, [1], "D:/Export")).toThrow();
    expect(() => queueDestinations(items, [1], "\\\\studio\\share")).toThrow();
    expect(queueDestinations(items, [1], "/out")[0].path).toBe(`/out/${filename}`);
  },
);

it("keeps ordinary names that start with device letters and verbatim Windows filenames", () => {
  const source = (name: string) => [{ id: 1, outputPath: `/source/${name}` }];
  expect(queueDestinations(source("COM10.v2.mp4"), [1], "E:/out")[0].path).toBe("E:/out/COM10.v2.mp4");
  expect(queueDestinations(source("NUL.mov"), [1], "\\\\?\\C:\\out")[0].path).toBe("\\\\?\\C:\\out\\NUL.mov");
});

it.each([1, 2])("reserves secondary output paths even on selected item %i", owner => {
  const items = [1, 2].map(id => ({
    id, outputPath: `/old/${id}.mov`,
    extraOutputs: id === owner ? [{ outputPath: null }, { outputPath: "/out/1.mov" }] : [],
  }));
  expect(() => queueDestinations(items, [1], "/out")).toThrow("Zielpfad");
});
