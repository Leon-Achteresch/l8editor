import { expect, it } from "vitest";
import { recentProjectFolders } from "./recent-project-folders";

function labels(...paths: string[]) {
  return [...recentProjectFolders(paths.map(path => ({ path, openedAt: 1 }))).values()];
}

it("labels only repeated names and omits their shared parent directories", () => {
  expect(labels("/projects/Kino/Final/Film.ecproj", "/projects/Web/Final/film.ecproj", "/projects/Trailer.ecproj"))
    .toEqual(["Kino/Final/", "Web/Final/"]);
});

it("preserves distinguishing directories for nested folders, drives, network shares and relative paths", () => {
  expect(labels("a/f", "a/a/f")).toEqual(["a/", "a/a/"]);
  expect(labels("/f", "/archiv/f")).toEqual(["/", "/archiv/"]);
  expect(labels("f", "archiv/f")).toEqual([".", "archiv/"]);
  expect(labels("C:\\Kino\\f", "C:\\Web\\f")).toEqual(["Kino\\", "Web\\"]);
  expect(labels("C:\\f", "D:\\f")).toEqual(["C:\\", "D:\\"]);
  expect(labels("\\\\studio\\team1\\f", "\\\\studio\\team2\\f")).toEqual(["team1\\", "team2\\"]);
});
