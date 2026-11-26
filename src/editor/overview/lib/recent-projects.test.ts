import { expect, it } from "vitest";
import { MAX_RECENT_PROJECTS, parseRecentProjects, projectFileName, rememberProject } from "./recent-projects";

it("validates stored history and rejects malformed or unsafe dates", () => {
  for (const value of [null, "bad json", "{}", '[{"path":"","openedAt":1}]', '[{"path":"/a.ecproj","openedAt":9e20}]']) {
    expect(parseRecentProjects(value)).toEqual([]);
  }
});

it("keeps the latest visit per path and caps the history", () => {
  const entries = Array.from({ length: 25 }, (_, i) => ({ path: `/project-${i}.ecproj`, openedAt: i }));
  const history = parseRecentProjects(JSON.stringify([...entries, { path: "/project-24.ecproj", openedAt: 100 }]));
  expect(history).toHaveLength(MAX_RECENT_PROJECTS);
  expect(history[0]).toEqual({ path: "/project-24.ecproj", openedAt: 100 });
  expect(history.filter((entry) => entry.path === "/project-24.ecproj")).toHaveLength(1);
  const next = rememberProject(history, "/project-20.ecproj", 200);
  expect(next[0]).toEqual({ path: "/project-20.ecproj", openedAt: 200 });
  expect(next).toHaveLength(MAX_RECENT_PROJECTS);
});

it("names saved and untitled projects on both desktop platforms", () => {
  expect(projectFileName("/work/Film.ecproj")).toBe("Film.ecproj");
  expect(projectFileName("C:\\work\\Film.ecproj")).toBe("Film.ecproj");
  expect(projectFileName(null)).toBe("Unbenanntes Projekt");
});

it("recovers valid entries from a partially corrupt history and preserves literal paths", () => {
  const first = { path: "/video/Intro.ecproj", openedAt: 9 };
  const second = { path: "/video/Abspann.ecproj ", openedAt: 2 };
  const mixed = [null, first, { path: " ", openedAt: 10 }, second,
    { ...first, openedAt: 1 }, { ...second, openedAt: "yesterday" }];
  expect(parseRecentProjects(JSON.stringify(mixed))).toEqual([first, second]);
});
