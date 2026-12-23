import { QueryClient } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AppShell } from "@/features/shell/app-shell";
import { AppProviders } from "@/providers/app-providers";
import { Editor } from "../Editor";
import { createLiveValue } from "../playback/lib/live-value";
import type { Snapshot } from "../types/editor";

const LOADING_MS = 15_000;
const empty: Snapshot = { project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] }, comp: null, viewer: [], layer: null };
const state = { snapshot: empty as Snapshot | null, commands: [], bindings: [], frame: null, busy: false, running: createLiveValue(false),
  error: null, previewRevision: 0, execute: vi.fn().mockResolvedValue(true) };
vi.mock("../hooks/use-editor", () => ({ useEditor: () => state }));

beforeEach(() => {
  vi.spyOn(window, "requestIdleCallback").mockReturnValue(1);
  state.snapshot = empty;
});

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<LazyMotion features={domAnimation}><AppProviders queryClient={client}><AppShell><Editor /></AppShell></AppProviders></LazyMotion>);
}

it("opens a dialog on request although nothing was loaded ahead", async () => {
  show();
  fireEvent.click(screen.getByRole("button", { name: "Projekte öffnen" }));
  expect(await screen.findByRole("dialog", undefined, { timeout: LOADING_MS })).toBeTruthy();
}, 2 * LOADING_MS);

it("opens the add-ons on the start screen although nothing was loaded ahead", async () => {
  show();
  fireEvent.click(screen.getByRole("button", { name: "Mit Add-on starten" }));
  expect(await screen.findByRole("dialog", { name: "Add-ons" }, { timeout: LOADING_MS })).toBeTruthy();
}, 2 * LOADING_MS);

it("remembers a project as soon as it is open", async () => {
  state.snapshot = { ...empty, project: { ...empty.project, path: "/filme/urlaub.ecproj" } };
  show();
  await waitFor(() => expect(localStorage.getItem("l8.recent-projects")).toContain("urlaub.ecproj"), { timeout: LOADING_MS });
}, 2 * LOADING_MS);

it("opens the workspace of a project although nothing was loaded ahead", async () => {
  state.snapshot = { ...empty, comp: { id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] } };
  show();
  expect(await screen.findByRole("region", { name: "Komposition bearbeiten" }, { timeout: LOADING_MS })).toBeTruthy();
}, 2 * LOADING_MS);
