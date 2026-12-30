import { expect, it } from "vitest";
import { FILM, INTRO, sampleProject, sampleThread } from "../../test/studio-samples";
import { projectKey, sidebarRows } from "./sidebar-rows";

const OPEN = { query: "", closed: new Set<string>(), archiveOpen: false };
const projects = [
  sampleProject("Intro", INTRO, [sampleThread("b", INTRO, 60, { title: "Logo fliegt" }), sampleThread("x", INTRO, 1, { archived: true, title: "Alter Entwurf" })]),
  sampleProject("Überblick", FILM, [sampleThread("a2", FILM, 90, { title: "Schnitt" }), sampleThread("a1", FILM, 5, { title: "Untertitel" })]),
  sampleProject("Nur Archiv", null, [sampleThread("y", null, 2, { archived: true, title: "Weg damit" })]),
];
const ids = (rows: ReturnType<typeof sidebarRows>) => rows.map((row) => row.id);

it("sorts projects and chats by last activity and keeps archived chats in their own section", () => {
  expect(ids(sidebarRows(projects, OPEN))).toEqual([projectKey({ path: FILM }), "a1", "a2", "b", "archive"]);
  expect(ids(sidebarRows(projects, { ...OPEN, archiveOpen: true })).slice(-3)).toEqual(["archive", "x", "y"]);
});

it("hides the chats of a closed project", () => {
  const rows = sidebarRows(projects, { ...OPEN, closed: new Set([projectKey({ path: FILM })]) });
  expect(ids(rows)).toEqual([projectKey({ path: FILM }), "b", "archive"]);
  expect(rows[0]).toMatchObject({ kind: "project", open: false, count: 2 });
});

it("finds chats by title and whole projects by name, also in closed groups and the archive", () => {
  const closed = new Set([projectKey({ path: FILM }), projectKey({ path: INTRO })]);
  expect(ids(sidebarRows(projects, { query: "uber", closed, archiveOpen: false }))).toEqual([projectKey({ path: FILM }), "a1", "a2"]);
  expect(ids(sidebarRows(projects, { query: " LOGO ", closed, archiveOpen: false }))).toEqual(["b"]);
  expect(ids(sidebarRows(projects, { query: "entwurf", closed, archiveOpen: false }))).toEqual(["archive", "x"]);
  expect(sidebarRows(projects, { query: "nichts", closed, archiveOpen: false })).toEqual([]);
});

it("numbers the chats of a project for screen readers", () => {
  expect(sidebarRows(projects, OPEN)[2]).toMatchObject({ kind: "thread", position: 2, count: 2, parent: projectKey({ path: FILM }) });
});

it("shows a project with a single chat as one row that keeps its project and stands apart from the group above", () => {
  const [, , , lonely] = sidebarRows(projects, OPEN);
  expect(lonely).toMatchObject({ kind: "thread", id: "b", parent: null, gap: true, project: { name: "Intro" } });
  const second = { ...projects[0], threads: [...projects[0].threads, sampleThread("c", INTRO, 70)] };
  expect(ids(sidebarRows([second], OPEN))).toEqual([projectKey({ path: INTRO }), "b", "c", "archive"]);
  expect(ids(sidebarRows([second], { ...OPEN, query: "logo" }))).toEqual([projectKey({ path: INTRO }), "b"]);
});
