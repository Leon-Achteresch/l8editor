import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ProjectOverview } from "./ProjectOverview";
import { RECENT_PROJECTS_KEY } from "./lib/recent-projects";
import type { Snapshot } from "../types/editor";
import type { ProjectOverviewProps } from "./types/project-overview";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
vi.mock("../lib/engine", () => ({ engineCall: vi.fn().mockResolvedValue(null), frameSchema: { parse: vi.fn() } }));

const snapshot: Snapshot = {
  project: { path: "/studio/Film.ecproj", dirty: true, time: 0, selectedLayers: [], items: [
    { id: 1, name: "Intro", type: "Composition", size: [1920, 1080], duration: 5, frameRate: 30 },
    { id: 2, name: "Abspann", type: "Composition", size: [1080, 1920], duration: 3, frameRate: 24 },
    { id: 3, name: "Musik", type: "Audio" },
  ] },
  comp: { id: 1, name: "Intro", width: 1920, height: 1080, duration: 5, frameRate: 30, layers: [] },
  viewer: [], layer: null,
};

function setup(overrides: Partial<ProjectOverviewProps> = {}) {
  const props: ProjectOverviewProps = { open: true, onOpenChange: vi.fn(), snapshot, busy: false, engineError: null,
    execute: vi.fn().mockResolvedValue(true), onCreate: vi.fn(), onRequest: vi.fn(), ...overrides };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(<QueryClientProvider client={client}><ProjectOverview {...props} /></QueryClientProvider>);
  return { ...view, props, client, user: userEvent.setup() };
}

it("shows all compositions, filters them and opens the chosen composition", async () => {
  const { props, user } = setup();
  expect(screen.getByText("Ungespeicherte Änderungen")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /Kompositionen verwalten/ }));
  expect(screen.getByText("Im Editor")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Musik öffnen" })).toBeNull();
  await user.type(screen.getByRole("searchbox"), "absp");
  expect(screen.queryByRole("button", { name: "Intro öffnen" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Abspann öffnen" }));
  expect(props.execute).toHaveBeenCalledWith("comp.open", { comp: 2 });
  await waitFor(() => expect(props.onOpenChange).toHaveBeenCalledWith(false));
});

it("keeps the overview open if opening a composition is cancelled or fails", async () => {
  const { props, user } = setup({ execute: vi.fn().mockResolvedValue(false), engineError: "Datei nicht gefunden" });
  await user.click(screen.getByRole("button", { name: /Kompositionen verwalten/ }));
  await user.click(screen.getByRole("button", { name: "Abspann öffnen" }));
  expect(props.onOpenChange).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toBe("Datei nicht gefunden");
});

it("saves in place and keeps controls locked until the command finishes", async () => {
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const { user, props } = setup({ execute });
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("file.save", {});
  expect(screen.getByRole("button", { name: "Speichern" }).hasAttribute("disabled")).toBe(true);
  await user.keyboard("{Escape}");
  expect(props.onOpenChange).not.toHaveBeenCalled();
  finish(true);
  await waitFor(() => expect(screen.getByRole("button", { name: "Speichern" }).hasAttribute("disabled")).toBe(false));
  expect(props.onOpenChange).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Speichern unter …" }));
  expect(execute).toHaveBeenLastCalledWith("file.saveAs", {});
  finish(true);
});

it("remembers saved projects and sends recent and new projects through the editor command handler", async () => {
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([{ path: "/studio/Trailer.ecproj", openedAt: 1 }]));
  const { user, props } = setup();
  const projects = screen.getByRole("list", { name: "Zuletzt verwendete Projekte" });
  expect(within(projects).getByRole("button", { name: "Film.ecproj öffnen" }).hasAttribute("disabled")).toBe(false);
  await user.type(screen.getByRole("searchbox"), "trailer studio");
  expect(within(projects).queryByRole("button", { name: "Film.ecproj öffnen" })).toBeNull();
  await user.click(within(projects).getByRole("button", { name: "Trailer.ecproj öffnen" }));
  expect(props.execute).toHaveBeenCalledWith("file.open", { path: "/studio/Trailer.ecproj" });
  expect(props.onOpenChange).toHaveBeenCalledWith(false);
  await user.click(screen.getByRole("button", { name: "Öffnen …" }));
  expect(props.execute).toHaveBeenLastCalledWith("file.open", {});
  await user.click(screen.getByRole("button", { name: "Neues Projekt" }));
  expect(props.execute).toHaveBeenCalledWith("file.newProject", {});
  expect(props.execute).toHaveBeenLastCalledWith("comp.new", { name: "Hauptkomposition", width: 1920, height: 1080, frameRate: 30, duration: 5 });
  expect(JSON.parse(localStorage.getItem(RECENT_PROJECTS_KEY) ?? "[]")[0].path).toBe(snapshot.project.path);
});

it("shows empty search results and opens composition setup", async () => {
  const { props, user } = setup();
  await user.click(screen.getByRole("button", { name: /Kompositionen verwalten/ }));
  await user.type(screen.getByRole("searchbox"), "xyz");
  expect(screen.getByText("Keine Treffer")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Neue Komposition" }));
  expect(props.onOpenChange).toHaveBeenCalledWith(false);
  expect(props.onCreate).toHaveBeenCalledOnce();
});

it("forgets one matching path, keeps edits from another window and returns to the active search", async () => {
  const old = { path: "/alt/Trailer.ecproj", openedAt: 1 };
  const other = { path: "/neu/Trailer.ecproj", openedAt: 2 };
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([old, other]));
  const { props, user, unmount } = setup();
  const search = screen.getByRole("searchbox");
  await user.type(search, "Trailer");
  const latest = { path: "/parallel/Heute.ecproj", openedAt: Date.now() };
  const stored = JSON.parse(localStorage.getItem(RECENT_PROJECTS_KEY) ?? "[]");
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([latest, ...stored]));
  const remove = screen.getByRole("button", { name: /Trailer\.ecproj.*alt.*aus Verlauf entfernen/ });
  remove.focus();
  await user.keyboard("{Enter}");
  expect(document.activeElement).toBe(search);
  expect(search).toHaveProperty("value", "Trailer");
  expect(screen.getByRole("button", { name: "Trailer.ecproj öffnen" })).toHaveProperty("title", other.path);
  expect(props.execute).not.toHaveBeenCalled();
  expect(props.onOpenChange).not.toHaveBeenCalled();
  unmount();
  setup();
  expect(screen.getByRole("button", { name: "Heute.ecproj öffnen" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Trailer.ecproj öffnen" })).toHaveProperty("title", other.path);
  expect(screen.queryByTitle(old.path)).toBeNull();
});

it("keeps the recent entry available when storing its removal fails and allows retry", async () => {
  const { user, props } = setup();
  const button = screen.getByRole("button", { name: "Film.ecproj aus Verlauf entfernen" });
  const original = localStorage.getItem(RECENT_PROJECTS_KEY);
  vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new Error("QuotaExceeded"); });
  await user.click(button);
  expect(screen.getByRole("alert").textContent).toContain("nicht aus dem Verlauf entfernt");
  expect(localStorage.getItem(RECENT_PROJECTS_KEY)).toBe(original);
  expect(button.isConnected).toBe(true);
  await user.click(button);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("Noch keine Projekte")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Projekt fortsetzen" })).toBeTruthy();
  expect(props.execute).not.toHaveBeenCalled();
});

it("keeps duplicate project names distinguishable when searching and opens the chosen path", async () => {
  const path = "/kunden/Sommer/Final/Intro.ecproj";
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([
    { path, openedAt: 2 }, { path: "/kunden/Winter/Final/Intro.ecproj", openedAt: 1 },
  ]));
  const { user, props } = setup();
  const summer = screen.getByRole("button", { name: "Intro.ecproj (Sommer/Final/) öffnen" });
  expect(within(summer).getByText("Sommer/Final/")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Intro.ecproj (Winter/Final/) öffnen" })).toBeTruthy();
  await user.type(screen.getByRole("searchbox"), "sommer");
  expect(screen.queryByText("Winter/Final/")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Intro.ecproj (Sommer/Final/) öffnen" }));
  expect(props.execute).toHaveBeenCalledWith("file.open", { path });
});

it("keeps unavailable project actions disabled and reports a disconnected engine", () => {
  setup({ snapshot: null, engineError: "Verbindung nicht verfügbar" });
  expect(screen.getByText("Kein Projekt geöffnet")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe("Verbindung nicht verfügbar");
  expect(screen.getByRole("button", { name: "Speichern" }).hasAttribute("disabled")).toBe(true);
});

it("prioritizes projects every time the overview opens and offers the current project as a composition entry", async () => {
  const { user, props, client, rerender } = setup();
  expect(screen.getByRole("dialog", { name: "Projekte" })).toBeTruthy();
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByText("Dein nächster Schnitt.")).toBeNull();
  expect(screen.queryByText("Ungespeicherte Änderungen werden vor einem Projektwechsel abgefragt.")).toBeNull();
  await user.click(screen.getByRole("button", { name: /Kompositionen verwalten/ }));
  expect(screen.getByRole("dialog", { name: "Film.ecproj" })).toBeTruthy();
  expect(props.execute).not.toHaveBeenCalled();
  await user.type(screen.getByRole("searchbox"), "Intro");
  await user.click(screen.getByRole("button", { name: "Alle Projekte" }));
  expect(screen.getByRole("searchbox")).toHaveProperty("value", "");
  await user.click(screen.getByRole("button", { name: /Kompositionen verwalten/ }));
  rerender(<QueryClientProvider client={client}><ProjectOverview {...props} open={false} /></QueryClientProvider>);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  rerender(<QueryClientProvider client={client}><ProjectOverview {...props} open /></QueryClientProvider>);
  expect(await screen.findByRole("dialog", { name: "Projekte" })).toBeTruthy();
});

it("keeps an unsaved project accessible and scopes compositions beneath it", async () => {
  const { user, props } = setup({ snapshot: { ...snapshot, project: { ...snapshot.project, path: null } } });
  expect(screen.getByRole("region", { name: "Aktuelles Projekt" }).textContent).toContain("Unbenanntes Projekt");
  await user.click(screen.getByRole("button", { name: /Kompositionen verwalten/ }));
  expect(screen.getByRole("dialog", { name: "Unbenanntes Projekt" })).toBeTruthy();
  expect(screen.getByRole("region", { name: "Kompositionen im Projekt" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Alle Projekte" }));
  await user.click(screen.getByRole("button", { name: "Projekt fortsetzen" }));
  expect(props.onOpenChange).toHaveBeenCalledWith(false);
  expect(props.execute).not.toHaveBeenCalled();
});

it("reopens an existing composition when resuming a project without an active one", async () => {
  const { user, props } = setup({ snapshot: { ...snapshot, comp: null } });
  await user.click(screen.getByRole("button", { name: "Projekt fortsetzen" }));
  expect(props.execute).toHaveBeenCalledWith("comp.open", { comp: 1 });
  await waitFor(() => expect(props.onOpenChange).toHaveBeenCalledWith(false));
});

it("keeps the project list visible after a cancelled project switch", async () => {
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([{ path: "/studio/Trailer.ecproj", openedAt: 1 }]));
  const { user, props } = setup({ execute: vi.fn().mockResolvedValue(false) });
  await user.click(screen.getByRole("button", { name: "Trailer.ecproj öffnen" }));
  expect(props.onOpenChange).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: "Projekte" })).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Kompositionen im Projekt" })).toBeNull();
});

it("leaves the overview before setting up the first section of an empty project", async () => {
  const { user, props } = setup({ snapshot: { ...snapshot, comp: null, project: { ...snapshot.project, items: [] } } });
  await user.click(screen.getByRole("button", { name: "Projekt fortsetzen" }));
  expect(props.onOpenChange).toHaveBeenCalledWith(false);
  expect(props.onCreate).toHaveBeenCalledOnce();
});

it("offers one project-open action when the recent-project list is empty", () => {
  localStorage.removeItem(RECENT_PROJECTS_KEY);
  setup({ snapshot: { ...snapshot, project: { ...snapshot.project, path: null } } });
  expect(screen.getByText("Noch keine Projekte")).toBeTruthy();
  expect(screen.getAllByRole("button", { name: /^(Projekt öffnen|Öffnen) …$/ })).toHaveLength(1);
});

it("offers returning to the editor only through resume and the dialog close button", () => {
  setup();
  expect(screen.queryByRole("button", { name: "Zum Editor" })).toBeNull();
  expect(screen.getByRole("button", { name: "Projekt fortsetzen" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Schließen" })).toBeTruthy();
});

it("explains why it opened, only beside the projects", async () => {
  const { user } = setup({ notice: "Öffne dein Projekt hier." });
  expect(screen.getByText("Öffne dein Projekt hier.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /Kompositionen verwalten/ }));
  expect(screen.queryByText("Öffne dein Projekt hier.")).toBeNull();
});
