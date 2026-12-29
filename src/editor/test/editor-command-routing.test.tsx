import { QueryClient } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, expect, it, vi } from "vitest";
import { LazyEditorDialogs } from "../shell/LazyEditorDialogs";
import { LazyEditorPanels } from "../shell/LazyEditorPanels";
import { AppProviders } from "@/providers/app-providers";
import { AppShell } from "@/features/shell/app-shell";
import { Editor } from "../Editor";
import type { EngineCommand, Snapshot } from "../types/editor";

beforeAll(() => Promise.all([LazyEditorPanels.preload(), LazyEditorDialogs.preload()]));

const state = vi.hoisted(() => ({ execute: vi.fn().mockResolvedValue(true), commands: new Array<EngineCommand>() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: vi.fn().mockResolvedValue([]) }));
vi.mock("../hooks/use-editor", () => ({ useEditor: () => ({ ...state, snapshot: {
  project: { path: null, dirty: false, time: 0, selectedLayers: [7], items: [] },
  comp: { id: 1, name: "Intro", width: 640, height: 360, duration: 5, frameRate: 30, layers: [{ id: 7, name: "Title", type: "Text", in: 0, out: 5, start: 0, stretch: 100 }] },
  layer: { properties: { uid: 0, path: "", name: "Layer", children: [] } }, viewer: [],
} satisfies Snapshot, bindings: [], frame: null, busy: false, running: { get: () => false, set: () => {}, subscribe: () => () => {} }, error: null, previewRevision: 0 }) }));

it("routes unbound native file commands through the file picker instead of a typed-path dialog", async () => {
  state.commands = [{ id: "file.saveCopyAsXml", label: "Save a Copy As XML", params: "{path}", enabled: true, why: null }];
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: vi.fn() });
  const user = userEvent.setup();
  render(<AppProviders queryClient={new QueryClient()}><AppShell><Editor /></AppShell></AppProviders>);
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  await user.type(screen.getByPlaceholderText("Befehl suchen …"), "XML");
  await user.click(screen.getByRole("option", { name: "XML-Kopie speichern …" }));
  expect(state.execute).toHaveBeenCalledWith("file.saveCopyAsXml", {});
  expect(screen.queryByRole("textbox", { name: "Dateipfad" })).toBeNull();
});

it("opens the existing palette for expression text search instead of a raw parameter dialog", async () => {
  state.execute.mockClear();
  state.commands = [{ id: "expr.search", label: "Search Expression Text", params: "{query}", enabled: true, why: null }];
  const user = userEvent.setup();
  render(<AppProviders queryClient={new QueryClient()}><AppShell><Editor /></AppShell></AppProviders>);
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  await user.type(screen.getByPlaceholderText("Befehl suchen …"), "expr.search");
  await user.click(screen.getByRole("option", { name: "Expressions durchsuchen …" }));
  expect(await screen.findByPlaceholderText("Expressiontext suchen …")).toBeTruthy();
  expect(state.execute).not.toHaveBeenCalled();
  expect(document.querySelector(".shortcut-dialog")).toBeNull();
});


it.each([
  ["effect.apply", "Effekt hinzufügen …", "{effect, layers?}", "Effekte"],
  ["anim.applyBuiltinPreset", "Animationsvorlage …", "{preset, layers?}", "Animationen"],
])("opens the existing library for %s instead of submitting missing parameters", async (id, label, params, kind) => {
  state.execute.mockClear();
  state.commands = [{ id, label, params, enabled: true, why: null }];
  const user = userEvent.setup();
  render(<AppProviders queryClient={new QueryClient()}><AppShell><Editor /></AppShell></AppProviders>);
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  await user.type(screen.getByPlaceholderText("Befehl suchen …"), id);
  await user.click(screen.getByRole("option", { name: label }));
  expect(state.execute).not.toHaveBeenCalled();
  const search = screen.getByRole("textbox", { name: "Effekte und Animationen suchen" });
  await waitFor(() => expect(document.activeElement).toBe(search));
  expect(screen.getByRole("button", { name: kind }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("tab", { name: "Effekte" }).getAttribute("aria-selected")).toBe("true");
  expect(document.querySelector(".shortcut-dialog")).toBeNull();
});

it("focuses the composition form instead of opening a second settings dialog", async () => {
  state.execute.mockClear();
  state.commands = [{ id: "comp.settings", label: "Settings", params: "{width?,height?,frameRate?,duration?}", enabled: true, why: null }];
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: vi.fn() });
  const user = userEvent.setup();
  render(<AppProviders queryClient={new QueryClient()}><AppShell><Editor /></AppShell></AppProviders>);
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  await user.type(screen.getByPlaceholderText("Befehl suchen …"), "comp.settings");
  await user.click(screen.getByRole("option", { name: "Einstellungen …" }));
  expect(document.querySelector(".shortcut-dialog")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Kompositionsname" })));
  expect(state.execute).not.toHaveBeenCalled();
  expect(screen.getByRole("textbox", { name: "Kompositionsname" }).tabIndex).toBe(0);
});
