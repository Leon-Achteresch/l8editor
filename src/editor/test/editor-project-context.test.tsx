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
import type { LottieExportReport } from "../export/types/lottie-export-result";
import type { ProjectOpenReport } from "../project/types/project-open-report";
import type { Snapshot } from "../types/editor";

beforeAll(() => Promise.all([LazyEditorPanels.preload(), LazyEditorDialogs.preload()]));

const snapshot: Snapshot = {
  project: { path: "/first.ecproj", dirty: false, time: 0, selectedLayers: [], items: [{ id: 1, name: "Intro", type: "Composition" }] },
  comp: { id: 1, name: "Intro", width: 640, height: 360, duration: 5, frameRate: 30, layers: [] },
  viewer: [], layer: null,
};
let exportReport: LottieExportReport | null = null;
let openingReport: ProjectOpenReport | null = null;
const state = { snapshot, projectGeneration: 0, commands: [], bindings: [], frame: null, busy: false, running: createLiveValue(false),
  error: null, previewRevision: 0, execute: vi.fn().mockResolvedValue(true) };
vi.mock("../hooks/use-editor", () => ({ useEditor: () => ({ ...state, projectOpenReport: openingReport, lottieExportReport: exportReport }) }));
beforeEach(() => { mockResizeHitAreas(); state.snapshot = snapshot; state.projectGeneration = 0; openingReport = null; exportReport = null; });

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const content = () => <AppProviders queryClient={client}><AppShell><Editor /></AppShell></AppProviders>;
  const view = render(content());
  return { user: userEvent.setup(), rerender: () => view.rerender(content()) };
}

it("clears project-local search, canvas and export drafts when a replacement reuses composition IDs", async () => {
  const { user, rerender } = setup();
  await user.type(screen.getByRole("searchbox", { name: "Projekt durchsuchen" }), "old search");
  await user.click(screen.getByRole("button", { name: "Raster" }));
  await user.click(screen.getByRole("button", { name: "Export" }));
  await user.clear(screen.getByRole("textbox", { name: "Export Dateiname" }));
  await user.type(screen.getByRole("textbox", { name: "Export Dateiname" }), "Old output");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  state.snapshot = { ...snapshot, project: { ...snapshot.project, path: "/second.ecproj" } };
  state.projectGeneration += 1;
  rerender();
  expect(screen.getByRole("searchbox", { name: "Projekt durchsuchen" })).toHaveProperty("value", "");
  expect(screen.getByRole("button", { name: "Raster" }).getAttribute("aria-pressed")).toBe("false");
  await user.click(screen.getByRole("button", { name: "Export" }));
  expect(screen.getByRole("textbox", { name: "Export Dateiname" })).toHaveProperty("value", "Intro");
});

it("keeps local controls when saving the same project under another name", async () => {
  const { user, rerender } = setup();
  const search = screen.getByRole("searchbox", { name: "Projekt durchsuchen" });
  await user.type(search, "Intro");
  await user.click(screen.getByRole("button", { name: "Raster" }));
  state.snapshot = { ...snapshot, project: { ...snapshot.project, path: "/saved-as.ecproj" } };
  rerender();
  expect(screen.getByRole("searchbox", { name: "Projekt durchsuchen" })).toBe(search);
  expect(search).toHaveProperty("value", "Intro");
  expect(screen.getByRole("button", { name: "Raster" }).getAttribute("aria-pressed")).toBe("true");
  expect(within(screen.getByRole("region", { name: "Projekt und Medien" })).getByRole("button", { name: /Intro/ })).toBeTruthy();
});

it("binds opening details to the project generation and drops prior notes even when the path is reused", async () => {
  openingReport = { path: "/first.ecproj", savedBy: "0.19.0", repaired: ["Old correction"], newerVersion: false };
  const { user, rerender } = setup();
  await user.click(within(screen.getByRole("complementary", { name: "Öffnungshinweise" })).getByRole("button", { name: "Details" }));
  expect(screen.getByText("Old correction")).toBeTruthy();
  openingReport = { ...openingReport, savedBy: null, repaired: ["Current correction"] };
  state.projectGeneration += 1;
  rerender();
  expect(screen.queryByText("Old correction")).toBeNull();
  expect(screen.queryByText("Current correction")).toBeNull();
  await user.click(within(screen.getByRole("complementary", { name: "Öffnungshinweise" })).getByRole("button", { name: "Details" }));
  expect(screen.getByText("Current correction")).toBeTruthy();
  expect(screen.getByText("Speicherversion nicht angegeben.")).toBeTruthy();
  openingReport = null;
  state.projectGeneration += 1;
  rerender();
  expect(screen.queryByRole("complementary", { name: "Öffnungshinweise" })).toBeNull();
});


it("resets Lottie details for a new export action and removes them on project replacement", async () => {
  exportReport = { actionId: 1, result: { path: "/exports/same.json", bytes: 123, warnings: ["Old layer: omitted effect"] } };
  const { user, rerender } = setup();
  await user.click(within(screen.getByRole("complementary", { name: "Lottie-Exporthinweise" })).getByRole("button", { name: "Details" }));
  expect(screen.getByText("Old layer: omitted effect")).toBeTruthy();
  exportReport = { actionId: 2, result: { path: "/exports/same.json", bytes: 234, warnings: ["Current layer: static text"] } };
  rerender();
  expect(screen.queryByText("Old layer: omitted effect")).toBeNull();
  expect(screen.queryByText("Current layer: static text")).toBeNull();
  await user.click(within(screen.getByRole("complementary", { name: "Lottie-Exporthinweise" })).getByRole("button", { name: "Details" }));
  expect(screen.getByText("Current layer: static text")).toBeTruthy();
  exportReport = null;
  state.projectGeneration += 1;
  rerender();
  expect(screen.queryByRole("complementary", { name: "Lottie-Exporthinweise" })).toBeNull();
});

it("uses a single read-only pinned viewer and routes inspector edits to the active child", async () => {
  state.snapshot = {
    ...snapshot,
    comp: {
      id: 2, name: "Untertitel", width: 320, height: 240, duration: 3, frameRate: 30, layers: [
        { id: 20, name: "Titelfarbe", type: "Solid", in: 0, out: 3, start: 0, stretch: 100 },
      ],
    },
    project: { ...snapshot.project, selectedLayers: [20] },
    layer: { properties: { uid: 21, name: "Titelfarbe", path: "", children: [
      { uid: 22, name: "Deckkraft", type: "scalar", path: "transform/opacity", value: 100, keys: [] },
    ] } },
    viewerPin: { comp: 1, name: "Hauptfilm", time: 1.5 },
  };
  state.execute.mockClear();
  const { user, rerender } = setup();
  const viewer = screen.getByRole("region", { name: "Kompositionsvorschau" });
  expect(within(viewer).getByRole("heading", { name: "Hauptfilm" })).toBeTruthy();
  expect(within(viewer).getByText("Untertitel")).toBeTruthy();
  expect(viewer.querySelectorAll(".viewer")).toHaveLength(1);
  expect(within(viewer).getByRole("group", { name: "Angeheftete Vorschau" })).toBeTruthy();
  expect(within(viewer).queryByRole("region", { name: "Komposition bearbeiten" })).toBeNull();
  expect(within(viewer).getByRole("button", { name: "Vorschau wiedergeben" })).toHaveProperty("disabled", true);
  const opacity = screen.getByRole("spinbutton", { name: "Deckkraft" });
  await user.clear(opacity);
  await user.type(opacity, "50");
  await user.keyboard("{Enter}");
  expect(state.execute).toHaveBeenCalledWith("prop.set", expect.objectContaining({ comp: 2, layer: 20, value: 50 }));
  await user.click(within(viewer).getByRole("button", { name: "Vorschau lösen" }));
  expect(state.execute).toHaveBeenCalledWith("view.closeLockedViewer");
  state.snapshot = { ...state.snapshot, viewerPin: null };
  rerender();
  expect(within(viewer).getByRole("heading", { name: "Untertitel" })).toBeTruthy();
  expect(within(viewer).getByRole("region", { name: "Komposition bearbeiten" })).toBeTruthy();
});
