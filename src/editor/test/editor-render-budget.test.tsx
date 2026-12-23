import { Profiler } from "react";
import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { LazyEditorDialogs } from "../shell/LazyEditorDialogs";
import { LazyEditorPanels } from "../shell/LazyEditorPanels";
import { AppProviders } from "@/providers/app-providers";
import { AppShell } from "@/features/shell/app-shell";
import { Editor } from "../Editor";
import { mockResizeHitAreas } from "../layout/test/mock-resize-hit-areas";
import type { Snapshot } from "../types/editor";

beforeAll(() => Promise.all([LazyEditorPanels.preload(), LazyEditorDialogs.preload()]));

const LAYERS = 200;
const COMMITS_PER_SELECTION = 3;
const MOUNTED_ROWS = 40;
const IDLE_MS = 1_000;
const SLOW_MACHINE_MS = 15_000;
const SETTLE_SECONDS = 15;

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true, Channel: class {} }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ isMaximized: async () => false, onResized: async () => () => {} }) }));

const layers = Array.from({ length: LAYERS }, (_, index) => ({ id: index + 10, name: `Ebene ${index + 1}`, type: "Solid", in: 0, out: 10, start: 0, stretch: 100 }));
let selected: number[] = [];
const snapshot = (): Snapshot => ({
  project: { path: "/gross.ecproj", dirty: false, time: 0, selectedLayers: selected, items: [{ id: 1, name: "Main", type: "Composition" }] },
  comp: { id: 1, name: "Main", width: 1920, height: 1080, duration: 10, frameRate: 30, layers }, viewer: [], layer: null,
});

beforeEach(() => {
  mockResizeHitAreas();
  selected = [];
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(26);
  invoke.mockImplementation(async (name: string, args: { command?: string; params?: { command: string; params: { layers: number[] } } }) => {
    if (name === "l8engine_editor_update") {
      if (args.params?.command === "layer.select") selected = args.params.params.layers;
      return { snapshot: snapshot(), commands: [], bindings: { preset: "Default", commands: [] }, frame: { src: "data:image/png;base64,frame", time: 0 } };
    }
    if (args.command === "comp.guideProfiles.list") return { profiles: [] };
    throw new Error("Im Test nicht verfügbar");
  });
});

it("selects a layer in a large project with few renders and stays still afterwards", async () => {
  let commits = 0;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { container } = render(<AppProviders queryClient={client}><Profiler id="app" onRender={() => { commits += 1; }}><AppShell><Editor /></AppShell></Profiler></AppProviders>);
  await screen.findByText(`${LAYERS} Ebenen`);
  const rows = container.querySelectorAll(".layer-timeline-row").length;
  expect(rows).toBeLessThanOrEqual(MOUNTED_ROWS);
  await waitFor(() => expect(screen.getAllByRole("button", { name: /^Sichtbarkeit: / })).toHaveLength(rows), { timeout: SLOW_MACHINE_MS });
  const frames = vi.spyOn(globalThis, "requestAnimationFrame");
  const timers = vi.spyOn(globalThis, "setInterval");
  const becomesQuiet = async () => {
    for (let second = 0; second < SETTLE_SECONDS; second++) {
      commits = 0;
      frames.mockClear();
      timers.mockClear();
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, IDLE_MS)); });
      if (commits + frames.mock.calls.length + timers.mock.calls.length === 0) return true;
    }
    return false;
  };
  expect(await becomesQuiet()).toBe(true);

  commits = 0;
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Ebene 2" })); });
  await waitFor(() => expect(screen.getByRole("button", { name: "Ebene 2" }).getAttribute("aria-pressed")).toBe("true"));
  expect(commits).toBeLessThanOrEqual(COMMITS_PER_SELECTION);

  expect(await becomesQuiet()).toBe(true);
}, 60_000);
