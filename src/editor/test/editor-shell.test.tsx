import { QueryClient } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { LazyEditorDialogs } from "../shell/LazyEditorDialogs";
import { LazyEditorPanels } from "../shell/LazyEditorPanels";
import { AppProviders } from "@/providers/app-providers";
import { AppShell } from "@/features/shell/app-shell";
import { Editor } from "../Editor";
import { createLiveValue } from "../playback/lib/live-value";
import { mockResizeHitAreas } from "../layout/test/mock-resize-hit-areas";
import type { Snapshot } from "../types/editor";

beforeAll(() => Promise.all([LazyEditorPanels.preload(), LazyEditorDialogs.preload()]));

const activeSnapshot: Snapshot = {
  project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] },
  comp: { id: 1, name: "Intro", width: 1920, height: 1080, duration: 5, frameRate: 30, layers: [] },
  viewer: [], layer: null,
};

const editorState = {
  snapshot: null as Snapshot | null, commands: [], bindings: [], frame: null, busy: false, running: createLiveValue(false),
  error: null, result: null, previewRevision: 0, execute: vi.fn().mockResolvedValue(true),
};

vi.mock("../hooks/use-editor", () => ({ useEditor: () => editorState }));

beforeEach(() => {
  mockResizeHitAreas();
  editorState.snapshot = null;
  editorState.busy = false;
  editorState.execute.mockClear();
});

function renderEditor() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const editor = () => <AppProviders queryClient={queryClient}><AppShell><Editor /></AppShell></AppProviders>;
  const view = render(editor());
  return { ...view, rerenderEditor: () => view.rerender(editor()) };
}

function getAppHeader() {
  const header = screen.getByRole("button", { name: "L8-Menü" }).closest("header");
  if (!header) throw new Error("App header missing");
  return header;
}

it("keeps project actions and the compact L8 menu in the header and creates compositions from the library", async () => {
  editorState.snapshot = activeSnapshot;
  const user = userEvent.setup();
  renderEditor();
  const header = getAppHeader();
  expect(within(header).getByRole("navigation", { name: "Projektpfad" })).toBeTruthy();
  expect(within(header).getByRole("button", { name: "Befehle suchen …" })).toBeTruthy();
  expect(within(header).queryByRole("menubar", { name: "Editormenü" })).toBeNull();
  expect(screen.queryByRole("menubar")).toBeNull();
  expect(within(header).getByRole("button", { name: "L8-Menü" })).toBeTruthy();
  expect(within(header).queryByRole("button", { name: "Komposition" })).toBeNull();
  await user.click(within(screen.getByRole("region", { name: "Projekt und Medien" })).getByRole("button", { name: "Komposition" }));
  expect(screen.getByRole("dialog", { name: "Neue Komposition" })).toBeTruthy();
  expect(editorState.execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Komposition erstellen" }));
  expect(editorState.execute).toHaveBeenCalledExactlyOnceWith("comp.new", { name: "Neue Komposition", width: 1920, height: 1080, frameRate: 30, duration: 5 });
});

it("focuses the timeline through workspace search without a navigation rail", async () => {
  editorState.snapshot = activeSnapshot;
  const user = userEvent.setup();
  Element.prototype.scrollIntoView = vi.fn();
  const { container } = renderEditor();
  expect(screen.queryByRole("navigation", { name: "Arbeitsbereiche" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  const palette = await screen.findByRole("dialog", { name: "Befehlszentrale" });
  await user.click(within(palette).getByRole("option", { name: /^Timeline/ }));
  await waitFor(() => expect(document.activeElement).toBe(container.querySelector(".timeline-workspace")));
});


it("shows editing tabs without a technical command console", () => {
  editorState.snapshot = activeSnapshot;
  renderEditor();
  const tabs = screen.getByRole("tablist", { name: "Inspector-Bereiche" });
  expect(within(tabs).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Eigenschaften", "Farbe", "Komposition"]);
  const library = screen.getByRole("tablist", { name: "Bibliotheksbereiche" });
  expect(within(library).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Medien", "Effekte", "Add-ons", "3D"]);
  expect(screen.queryByRole("combobox", { name: "Engine-Befehl" })).toBeNull();
  expect(screen.queryByText("Letzte Antwort")).toBeNull();
  expect(screen.queryByText(/Engine (verbunden|offline|nicht verbunden)/)).toBeNull();
});

it("opens the project overview from the breadcrumb and restores focus when dismissed", async () => {
  editorState.snapshot = activeSnapshot;
  const user = userEvent.setup();
  renderEditor();
  const trigger = within(getAppHeader()).getByRole("button", { name: "Projekte" });
  await user.click(trigger);
  expect(screen.getByRole("dialog", { name: "Projekte" })).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(trigger);
});

it("offers the project overview in the L8 menu and the existing command palette", async () => {
  const user = userEvent.setup();
  renderEditor();
  await user.click(screen.getByRole("button", { name: "L8-Menü" }));
  await user.click(within(screen.getByRole("dialog", { name: "L8-Menü" })).getByRole("button", { name: "Projekte" }));
  expect(await screen.findByRole("dialog", { name: "Projekte" })).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  const palette = await screen.findByRole("dialog", { name: "Befehlszentrale" });
  await user.type(within(palette).getByRole("combobox"), "Projekte");
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("dialog", { name: "Projekte" })).toBeTruthy();
});

it("places playback in the viewer and composition settings in the inspector tab", async () => {
  editorState.snapshot = activeSnapshot;
  const user = userEvent.setup();
  renderEditor();
  const viewer = screen.getByRole("region", { name: "Kompositionsvorschau" });
  expect(within(viewer).getByRole("toolbar", { name: "Wiedergabe und Vorschau" })).toBeTruthy();
  expect(within(viewer).getByRole("button", { name: "Vorschauoptionen" })).toBeTruthy();
  const inspector = screen.getByRole("complementary", { name: "Inspector" });
  await user.click(within(inspector).getByRole("tab", { name: "Komposition" }));
  const settings = within(inspector).getByRole("region", { name: "Kompositionseinstellungen" });
  expect(within(settings).queryByRole("toolbar")).toBeNull();
  expect(viewer.contains(settings)).toBe(false);
});

it("shows the welcome screen only while no composition is selected", async () => {
  const { rerenderEditor } = renderEditor();
  expect(screen.getByRole("heading", { name: "Gib deiner Idee Bewegung." })).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Kompositionsvorschau" })).toBeNull();
  expect(screen.queryByRole("tablist", { name: "Inspector-Bereiche" })).toBeNull();
  editorState.snapshot = activeSnapshot;
  rerenderEditor();
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Gib deiner Idee Bewegung." })).toBeNull());
  expect(screen.getByRole("region", { name: "Kompositionsvorschau" })).toBeTruthy();
  editorState.snapshot = { ...activeSnapshot, comp: null };
  rerenderEditor();
  expect(await screen.findByRole("heading", { name: "Gib deiner Idee Bewegung." })).toBeTruthy();
});

it("opens projects and starts a ready-to-edit project from welcome", async () => {
  const user = userEvent.setup();
  renderEditor();
  const welcome = screen.getByRole("region", { name: "Gib deiner Idee Bewegung." });
  const browse = within(welcome).getByRole("button", { name: "Projekte öffnen" });
  await user.click(browse);
  expect(screen.getByRole("dialog", { name: "Projekte" })).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(browse);
  await user.click(within(welcome).getByRole("button", { name: "Neues Projekt" }));
  await waitFor(() => expect(editorState.execute).toHaveBeenLastCalledWith("comp.new", { name: "Hauptkomposition", width: 1920, height: 1080, frameRate: 30, duration: 5 }));
  expect(editorState.execute).toHaveBeenCalledWith("file.newProject", {});
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("opens the demo from welcome and prevents actions while the editor is busy", async () => {
  const user = userEvent.setup();
  const { rerenderEditor } = renderEditor();
  expect(within(getAppHeader()).queryByRole("button", { name: "Demo öffnen" })).toBeNull();
  const welcome = screen.getByRole("region", { name: "Gib deiner Idee Bewegung." });
  await user.click(within(welcome).getByRole("button", { name: "Demo entdecken" }));
  expect(editorState.execute).toHaveBeenCalledExactlyOnceWith("file.openDemoProject", {});
  editorState.busy = true;
  rerenderEditor();
  for (const button of within(welcome).getAllByRole("button")) {
    expect(button.hasAttribute("disabled")).toBe(true);
    await user.click(button);
  }
  expect(editorState.execute).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("returns focus to the library action after dismissing composition setup", async () => {
  editorState.snapshot = activeSnapshot;
  const user = userEvent.setup();
  renderEditor();
  const trigger = within(screen.getByRole("region", { name: "Projekt und Medien" })).getByRole("button", { name: "Komposition" });
  await user.click(trigger);
  expect(screen.getByRole("dialog", { name: "Neue Komposition" })).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Neue Komposition" })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

it("returns focus to workspace search after dismissing setup opened from the palette", async () => {
  const user = userEvent.setup();
  renderEditor();
  const search = screen.getByRole("button", { name: "Befehle suchen …" });
  await user.click(search);
  const palette = await screen.findByRole("dialog", { name: "Befehlszentrale" });
  await user.type(within(palette).getByRole("combobox"), "Neue Komposition");
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("dialog", { name: "Neue Komposition" })).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Neue Komposition" })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(search));
});

it("retains timeline zoom and search when switching between editing views", async () => {
  editorState.snapshot = activeSnapshot;
  const user = userEvent.setup();
  renderEditor();
  const search = screen.getByRole("searchbox", { name: "Ebenen suchen" });
  await user.type(search, "Title");
  const zoom = screen.getByRole("slider", { name: "Timeline-Zoom" });
  await user.click(screen.getByRole("button", { name: "Timeline vergrößern" }));
  expect(zoom).toHaveProperty("value", "2");
  await user.click(screen.getByRole("tab", { name: "Spuren" }));
  expect(screen.queryByRole("searchbox", { name: "Ebenen suchen" })).toBeNull();
  await user.click(screen.getByRole("tab", { name: "Ebenen" }));
  expect(screen.getByRole("searchbox", { name: "Ebenen suchen" })).toBe(search);
  expect(search).toHaveProperty("value", "Title");
  expect(screen.getByRole("slider", { name: "Timeline-Zoom" })).toBe(zoom);
  expect(zoom).toHaveProperty("value", "2");
});

it("shows and clears the property shortcut filter without an engine command", async () => {
  editorState.snapshot = { ...activeSnapshot, project: { ...activeSnapshot.project, selectedLayers: [7] } };
  const user = userEvent.setup();
  renderEditor();
  await user.keyboard("p");
  const reset = screen.getByRole("button", { name: "Eigenschaftenfilter zurücksetzen" });
  expect(reset.textContent).toContain("Position");
  await user.click(reset);
  expect(screen.queryByRole("button", { name: "Eigenschaftenfilter zurücksetzen" })).toBeNull();
  expect(editorState.execute).not.toHaveBeenCalled();
});

it("saves dirty projects directly from the header", async () => {
  editorState.snapshot = { ...activeSnapshot, project: { ...activeSnapshot.project, dirty: true } };
  const user = userEvent.setup();
  renderEditor();
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(editorState.execute).toHaveBeenCalledExactlyOnceWith("file.save");
});

it("keeps project media and the workspace available after closing the last composition", () => {
  editorState.snapshot = { ...activeSnapshot, comp: null, project: { ...activeSnapshot.project, items: [{ id: 1, name: "Intro", type: "Composition" }] } };
  renderEditor();
  expect(screen.getByRole("region", { name: "Projekt und Medien" })).toBeTruthy();
  expect(screen.getByRole("region", { name: "Kompositionsvorschau" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Gib deiner Idee Bewegung." })).toBeNull();
  expect(screen.getByRole("button", { name: "Neue Ebene" })).toHaveProperty("disabled", true);
});
