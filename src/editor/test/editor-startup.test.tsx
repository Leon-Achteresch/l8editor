import { QueryClient } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeAll, afterEach, expect, it, vi } from "vitest";
import { LazyEditorDialogs } from "../shell/LazyEditorDialogs";
import { LazyEditorPanels } from "../shell/LazyEditorPanels";
import { AppProviders } from "@/providers/app-providers";
import { LazyMotion, domAnimation } from "motion/react";
import { AppShell } from "@/features/shell/app-shell";
import { Editor } from "../Editor";
import { createLiveValue } from "../playback/lib/live-value";
import type { Snapshot } from "../types/editor";

beforeAll(() => Promise.all([LazyEditorPanels.preload(), LazyEditorDialogs.preload()]));

const state = { snapshot: null as Snapshot | null, commands: [], bindings: [], frame: null, busy: false, running: createLiveValue(false),
  error: null, previewRevision: 0, execute: vi.fn().mockResolvedValue(true) };
vi.hoisted(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});
vi.mock("../hooks/use-editor", () => ({ useEditor: () => state }));
afterEach(() => vi.unstubAllGlobals());

it("shows an available workspace even when animation frames cannot complete", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const content = <LazyMotion features={domAnimation}><AppProviders queryClient={client}><AppShell><Editor /></AppShell></AppProviders></LazyMotion>;
  const view = render(content);
  expect(screen.getByRole("region", { name: "Gib deiner Idee Bewegung." })).toBeTruthy();
  state.snapshot = { project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] },
    comp: { id: 1, name: "Ready", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] }, viewer: [], layer: null };
  view.rerender(<LazyMotion features={domAnimation}><AppProviders queryClient={client}><AppShell><Editor /></AppShell></AppProviders></LazyMotion>);
  await waitFor(() => expect(screen.getByRole("region", { name: "Komposition bearbeiten" })).toBeTruthy(), { timeout: 500 });
  expect(screen.queryByRole("region", { name: "Gib deiner Idee Bewegung." })).toBeNull();
});
