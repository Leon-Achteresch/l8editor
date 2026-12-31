import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { useStudioStore } from "../lib/studio-store";
import { FILM, INTRO, sampleProject, sampleThread, showStudio } from "../test/studio-samples";
import { useStudioLayoutStore } from "./lib/studio-layout-store";
import { useThreadListStore } from "./lib/thread-list-store";
import { StudioSidebar } from "./StudioSidebar";

const { toast } = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock("@/lib/toast", () => ({ toast }));
const backend = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", async (original) => ({ ...await original<typeof import("@tauri-apps/api/core")>(), invoke: backend.invoke }));

const openThread = vi.fn(async (id: string) => { useStudioStore.setState({ activeThreadId: id }); });
const meta = (id: string) => useStudioStore.getState().projects.flatMap((project) => project.threads).find((thread) => thread.id === id);

beforeEach(() => {
  toast.success.mockClear();
  toast.error.mockClear();
  openThread.mockClear();
  backend.invoke.mockReset();
  backend.invoke.mockImplementation(async (command: string, args: { id: string; patch: object }) => command === "studio_thread_update" ? { ...meta(args.id), ...args.patch } : null);
  useThreadListStore.setState(useThreadListStore.getInitialState(), true);
  showStudio([
    sampleProject("Film", FILM, [sampleThread("schnitt", FILM, 5, { title: "Schnitt" }), sampleThread("titel", FILM, 20, { title: "Titel", unread: true })]),
    sampleProject("Intro", INTRO, [sampleThread("logo", INTRO, 30, { title: "Logo" })], false),
  ]);
  useStudioStore.setState({ openThread });
});

const openBeside = vi.fn(async () => {});
const renderSidebar = () => render(<StudioSidebar onOpenThread={openThread} onOpenBeside={openBeside} onNewThread={async (project) => useStudioStore.getState().newThread(project)} />);
const tree = () => screen.getByRole("tree", { name: "Projekte und Chats" });
const row = (name: RegExp) => screen.getByRole("treeitem", { name });
const cursor = () => document.getElementById(tree().getAttribute("aria-activedescendant") ?? "")?.getAttribute("aria-label");

it("names projects, chats, their state and a missing project file", () => {
  useStudioStore.setState({ runningThreadIds: ["schnitt"], waitingThreadIds: ["logo"], activeThreadId: "schnitt" });
  renderSidebar();
  expect(row(/^Film, 2 Chats$/).getAttribute("aria-expanded")).toBe("true");
  expect(screen.queryByRole("treeitem", { name: /^Intro/ })).toBeNull();
  expect(row(/^Logo, wartet auf dich, Projektdatei fehlt, /).textContent).toContain("Datei fehlt");
  expect(row(/^Logo/).getAttribute("aria-level")).toBe("1");
  expect(row(/^Schnitt, arbeitet, /).getAttribute("aria-selected")).toBe("true");
  expect(row(/^Titel, ungelesen, /).getAttribute("aria-posinset")).toBe("2");
  act(() => useStudioStore.setState({ waitingThreadIds: ["titel"] }));
  expect(within(row(/^Titel, wartet auf dich, /)).getByText("wartet auf dich")).toBeTruthy();
  act(() => useStudioStore.setState({ waitingThreadIds: [], failedThreadIds: ["titel"] }));
  expect(within(row(/^Titel, Fehler, /)).getByText("Fehler")).toBeTruthy();
  act(() => useStudioStore.setState({ failedThreadIds: [], queuedThreadIds: ["titel"] }));
  expect(within(row(/^Titel, eingereiht, /)).getByText("eingereiht")).toBeTruthy();
});

it("walks, opens and folds the tree with the keyboard and keeps the keys from the editor", async () => {
  const user = userEvent.setup();
  renderSidebar();
  act(() => tree().focus());
  expect(cursor()).toMatch(/^Film/);
  await user.keyboard("{ArrowDown}{ArrowDown}");
  expect(cursor()).toMatch(/^Titel/);
  await user.keyboard("{Enter}");
  expect(openThread).toHaveBeenCalledExactlyOnceWith("titel");
  await user.keyboard("{ArrowLeft}");
  expect(cursor()).toMatch(/^Film/);
  await user.keyboard("{ArrowLeft}");
  expect(row(/^Film/).getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("treeitem", { name: /^Titel/ })).toBeNull();
  await user.keyboard("{ArrowRight}{ArrowRight}");
  expect(cursor()).toMatch(/^Schnitt/);
  await user.keyboard("{End}");
  expect(cursor()).toMatch(/^Logo/);
  await user.keyboard("{ArrowLeft}");
  expect(cursor()).toMatch(/^Logo/);
  await user.keyboard("{Home}");
  expect(cursor()).toMatch(/^Film/);
});

it("renames with F2, ignores an empty title and cancels with Escape", async () => {
  const user = userEvent.setup();
  renderSidebar();
  act(() => tree().focus());
  await user.keyboard("{ArrowDown}{F2}");
  const field = screen.getByRole("textbox", { name: "Chat umbenennen" });
  expect(document.activeElement).toBe(field);
  await user.clear(field);
  await user.type(field, "  Rohschnitt {Enter}");
  expect(row(/^Rohschnitt/)).toBeTruthy();
  expect(document.activeElement).toBe(tree());
  expect(backend.invoke).toHaveBeenCalledExactlyOnceWith("studio_thread_update", { id: "schnitt", patch: { title: "Rohschnitt" } });
  await user.keyboard("{F2}");
  await user.clear(screen.getByRole("textbox", { name: "Chat umbenennen" }));
  await user.keyboard("{Enter}{F2}");
  await user.type(screen.getByRole("textbox", { name: "Chat umbenennen" }), "Falsch{Escape}");
  expect(row(/^Rohschnitt/)).toBeTruthy();
  expect(backend.invoke).toHaveBeenCalledOnce();
});

it("archives with an undo in the toast and lists the chat under Archiviert", async () => {
  const user = userEvent.setup();
  renderSidebar();
  await user.click(within(row(/^Titel/)).getByRole("button", { name: "Aktionen für Titel" }));
  await user.click(await screen.findByRole("menuitem", { name: "Archivieren" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
  expect(screen.queryByRole("treeitem", { name: /^Titel/ })).toBeNull();
  await user.click(row(/^Archiviert, 1 Chat$/));
  expect(row(/^Titel/)).toBeTruthy();
  await act(async () => { toast.success.mock.calls[0]?.[1].action.onClick(); });
  expect(meta("titel")?.archived).toBe(false);
  expect(screen.queryByRole("treeitem", { name: /^Archiviert/ })).toBeNull();
});

it("keeps the chat and offers no undo when archiving fails", async () => {
  backend.invoke.mockRejectedValue(new Error("Datenträger voll"));
  const user = userEvent.setup();
  renderSidebar();
  fireEvent.contextMenu(row(/^Titel/));
  await user.click(await screen.findByRole("menuitem", { name: "Archivieren" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
  expect(row(/^Titel/)).toBeTruthy();
  expect(toast.success).not.toHaveBeenCalled();
});

it("deletes at once with an undo and tells that project and media stay", async () => {
  const user = userEvent.setup();
  renderSidebar();
  act(() => tree().focus());
  await user.keyboard("{ArrowDown}{Delete}");
  expect(screen.queryByRole("treeitem", { name: /^Schnitt/ })).toBeNull();
  expect(toast.success.mock.calls[0]?.[0]).toBe("Chat gelöscht. Projekt und Medien bleiben.");
  expect(backend.invoke).not.toHaveBeenCalledWith("studio_thread_delete", expect.anything());
  await act(async () => { toast.success.mock.calls[0]?.[1].action.onClick(); });
  expect(row(/^Schnitt/)).toBeTruthy();
});

it("chooses several chats with Strg, Umschalt and the keyboard and acts on all of them", async () => {
  const user = userEvent.setup();
  act(() => useStudioStore.setState({ activeThreadId: "logo" }));
  renderSidebar();
  fireEvent.click(row(/^Schnitt/), { ctrlKey: true });
  expect(openThread).not.toHaveBeenCalled();
  expect(screen.getAllByRole("treeitem", { selected: true }).map((item) => item.getAttribute("aria-label")?.split(",")[0])).toEqual(["Schnitt", "Logo"]);
  fireEvent.click(row(/^Titel/), { shiftKey: true });
  expect(screen.getAllByRole("treeitem", { selected: true })).toHaveLength(2);
  fireEvent.contextMenu(row(/^Titel/));
  expect(await screen.findByText("2 Chats")).toBeTruthy();
  await user.click(screen.getByRole("menuitem", { name: "Archivieren" }));
  await waitFor(() => expect([meta("schnitt")?.archived, meta("titel")?.archived, meta("logo")?.archived]).toEqual([true, true, false]));
  expect(toast.success.mock.calls[0]?.[0]).toBe("2 Chats archiviert.");
  act(() => tree().focus());
  await user.keyboard("{Control>}a{/Control}");
  expect(screen.getAllByRole("treeitem", { selected: true })).toHaveLength(1);
  await user.keyboard("{Escape}{Enter}");
  expect(openThread).toHaveBeenCalledOnce();
});

it("pins chats above the projects and lets the keyboard reorder them", async () => {
  const user = userEvent.setup();
  renderSidebar();
  for (const name of ["Titel", "Schnitt"]) {
    await user.click(within(row(new RegExp(`^${name}`))).getByRole("button", { name: `Aktionen für ${name}` }));
    await user.click(await screen.findByRole("menuitem", { name: "Anheften" }));
  }
  const names = () => screen.getAllByRole("treeitem").map((item) => item.getAttribute("aria-label")?.split(",")[0]);
  await waitFor(() => expect(names()).toEqual(["Schnitt", "Titel", "Logo"]));
  expect(screen.getByText("Angeheftet")).toBeTruthy();
  act(() => tree().focus());
  await user.keyboard("{Home}{Alt>}{Shift>}{ArrowDown}{/Shift}{/Alt}");
  expect(names()).toEqual(["Titel", "Schnitt", "Logo"]);
  expect([meta("titel")?.order, meta("schnitt")?.order]).toEqual([0, 1]);
});

it("hangs subagents under their chat, folds them and offers only what fits them", async () => {
  const user = userEvent.setup();
  const agent = sampleThread("kind", FILM, 4, { title: "Szene eins", parent: { thread: "schnitt", call: "a" } });
  act(() => useStudioStore.setState(({ projects }) => ({ projects: projects.map((project) => project.path === FILM ? { ...project, threads: [...project.threads, agent] } : project) })));
  renderSidebar();
  expect(row(/^Film, 2 Chats$/)).toBeTruthy();
  expect(screen.queryByRole("treeitem", { name: /^Szene eins/ })).toBeNull();
  act(() => useStudioStore.setState({ runningThreadIds: ["kind"] }));
  expect(row(/^Szene eins, arbeitet/).getAttribute("aria-level")).toBe("3");
  expect(row(/^Schnitt, 1 Subagent/).getAttribute("aria-expanded")).toBe("true");
  fireEvent.contextMenu(row(/^Szene eins/));
  expect(await screen.findByRole("menuitem", { name: "Stoppen" })).toBeTruthy();
  expect(screen.queryByRole("menuitem", { name: "Archivieren" })).toBeNull();
  await user.click(screen.getByRole("menuitem", { name: "Daneben öffnen" }));
  expect(openBeside).toHaveBeenCalledExactlyOnceWith("kind");
  act(() => tree().focus());
  await user.keyboard("{ArrowLeft}{ArrowLeft}");
  expect(row(/^Schnitt/).getAttribute("aria-expanded")).toBe("false");
});

it("finds words inside messages and jumps to the place", async () => {
  const user = userEvent.setup();
  backend.invoke.mockImplementation(async (command: string) => command === "studio_thread_search" ? [{ thread: "logo", position: 6, excerpt: "… der Kaffee fließt langsam …" }] : null);
  renderSidebar();
  await user.type(screen.getByRole("searchbox"), "kaffee");
  const found = await screen.findByRole("treeitem", { name: "Logo: … der Kaffee fließt langsam …" });
  expect(within(found).getByText("Kaffee").tagName).toBe("MARK");
  await user.click(found);
  expect(openThread).toHaveBeenCalledExactlyOnceWith("logo");
  expect(useStudioLayoutStore.getState().jump).toEqual({ thread: "logo", position: 6 });
});

it("sorts by creation and keeps an own order of projects", async () => {
  const user = userEvent.setup();
  act(() => useStudioStore.setState({ projects: [
    sampleProject("Film", FILM, [sampleThread("a", FILM, 5, { createdAt: 1 }), sampleThread("b", FILM, 6, { createdAt: 9 })]),
    sampleProject("Intro", INTRO, [sampleThread("c", INTRO, 30, { createdAt: 5 }), sampleThread("d", INTRO, 40, { createdAt: 6 })]),
  ] }));
  renderSidebar();
  const names = () => screen.getAllByRole("treeitem").map((item) => item.getAttribute("aria-label")?.split(",")[0]);
  expect(names()).toEqual(["Film", "Chat a", "Chat b", "Intro", "Chat c", "Chat d"]);
  await user.click(screen.getByRole("button", { name: "Liste ordnen" }));
  await user.click(await screen.findByRole("menuitemradio", { name: "Zuletzt erstellt" }));
  expect(names()).toEqual(["Film", "Chat b", "Chat a", "Intro", "Chat d", "Chat c"]);
  fireEvent.contextMenu(row(/^Intro/));
  expect((await screen.findByRole("menuitem", { name: "Nach unten" })).getAttribute("aria-disabled")).toBe("true");
  await user.click(await screen.findByRole("menuitem", { name: "Nach oben" }));
  expect(names().filter((name) => !name?.startsWith("Chat"))).toEqual(["Intro", "Film"]);
  expect(useThreadListStore.getState().sort).toBe("own");
});

it("starts a new video or a new chat in a project whose file still exists", async () => {
  const user = userEvent.setup();
  renderSidebar();
  await user.click(screen.getByRole("button", { name: "Neuer Chat in Film" }));
  expect(useStudioStore.getState()).toMatchObject({ activeThreadId: null, newThreadProject: FILM });
  expect(row(/^Film/).getAttribute("aria-selected")).toBe("true");
  expect(screen.queryByRole("button", { name: "Neuer Chat in Intro" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Neues Video" }));
  expect(useStudioStore.getState().newThreadProject).toBeNull();
});

it("offers a new chat in the menu of a project that has only one", async () => {
  const user = userEvent.setup();
  act(() => useStudioStore.setState({ projects: [sampleProject("Film", FILM, [sampleThread("schnitt", FILM, 5, { title: "Schnitt" })]), sampleProject("Intro", INTRO, [sampleThread("logo", INTRO, 30, { title: "Logo" })], false)] }));
  renderSidebar();
  await user.click(within(row(/^Logo/)).getByRole("button", { name: "Aktionen für Logo" }));
  expect(screen.queryByRole("menuitem", { name: "Neuer Chat im Projekt" })).toBeNull();
  await user.keyboard("{Escape}");
  await user.click(within(row(/^Schnitt/)).getByRole("button", { name: "Aktionen für Schnitt" }));
  await user.click(await screen.findByRole("menuitem", { name: "Neuer Chat im Projekt" }));
  expect(useStudioStore.getState()).toMatchObject({ activeThreadId: null, newThreadProject: FILM });
});

it("searches, clears the search with Escape and explains empty, loading and failed lists", async () => {
  const user = userEvent.setup();
  renderSidebar();
  const search = screen.getByRole("searchbox", { name: "Projekte, Chats und Nachrichten durchsuchen" });
  await user.type(search, "logo");
  await waitFor(() => expect(screen.queryByRole("treeitem", { name: /^Schnitt/ })).toBeNull());
  expect(row(/^Logo/)).toBeTruthy();
  await user.type(search, "xy");
  expect(await screen.findByText("Nichts gefunden für „logoxy“.")).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(row(/^Schnitt/)).toBeTruthy();
  act(() => useStudioStore.setState({ projects: [] }));
  expect(await screen.findByText(/Noch keine Chats/)).toBeTruthy();
  act(() => useStudioStore.setState({ projectsStatus: "loading" }));
  expect(screen.getByRole("status").textContent).toBe("Chats werden geladen …");
  act(() => useStudioStore.setState({ projectsStatus: "failed", projectsError: "Ordner gesperrt" }));
  expect(screen.getByRole("alert").textContent).toContain("Ordner gesperrt");
  await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
  expect(useStudioStore.getState().loadProjects).toHaveBeenCalledOnce();
});
