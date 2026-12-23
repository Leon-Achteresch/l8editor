import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { engineCall } from "@/editor/lib/engine";
import { DEFAULT_EDITOR_SETTINGS } from "@/lib/editor-settings";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { DEFAULT_PRESET } from "../shortcuts/lib/shortcut-presets";
import { TEST_ENGINE_SETTINGS } from "../test/engine-settings";
import { ALL_SECTIONS } from "../lib/reset-settings";
import { useResetSettings } from "./use-reset-settings";

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast: toasts }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: vi.fn() }));
vi.mock("@/editor/lib/engine", () => ({ engineCall: vi.fn() }));

const CHANGED = { ...TEST_ENGINE_SETTINGS, autoSave: { ...TEST_ENGINE_SETTINGS.autoSave, intervalMinutes: 3 } };

function Wrapper({ children }: PropsWithChildren) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;
}

function engineAnswers(failure?: string) {
  vi.mocked(engineCall).mockImplementation((command) => {
    if (command === failure) return Promise.reject(new Error("Kein Speicherplatz"));
    if (command === "prefs.get") return Promise.resolve(CHANGED);
    if (command === "l8.settingsDefaults") return Promise.resolve(TEST_ENGINE_SETTINGS);
    if (command === "shortcuts.list") return Promise.resolve({ preset: "Meine", presets: [DEFAULT_PRESET, "Meine"], commands: [] });
    return Promise.resolve({});
  });
}

const sent = (command: string) => vi.mocked(engineCall).mock.calls.filter(([name]) => name === command).map(([, params]) => params);

beforeEach(() => { useEditorSettings.setState(DEFAULT_EDITOR_SETTINGS); engineAnswers(); });

it("restores the engine defaults of one section and brings the old values back", async () => {
  const { result } = renderHook(() => useResetSettings(), { wrapper: Wrapper });
  await act(() => result.current(["backup"], "Sicherungen"));
  const [reset] = sent("prefs.set");
  expect(reset).toEqual({ values: expect.objectContaining({ "autoSave.intervalMinutes": 20, "startup.offerCrashRecovery": true }) });
  expect(JSON.stringify(reset)).not.toContain("memory.");
  const undo = toasts.success.mock.calls[0]?.[1]?.action.onClick;
  await act(async () => { undo(); await Promise.resolve(); });
  expect(sent("prefs.set")[1]).toEqual({ values: expect.objectContaining({ "autoSave.intervalMinutes": 3 }) });
});

it("returns to the default shortcuts without deleting an own preset", async () => {
  const { result } = renderHook(() => useResetSettings(), { wrapper: Wrapper });
  await act(() => result.current(["shortcuts"], "Tastenkürzel"));
  expect(sent("shortcuts.preset")).toEqual([{ op: "select", name: DEFAULT_PRESET }]);
  await act(async () => { toasts.success.mock.calls[0]?.[1]?.action.onClick(); await Promise.resolve(); });
  expect(sent("shortcuts.preset")[1]).toEqual({ op: "select", name: "Meine" });
});

it("leaves shortcuts alone when everything else is reset", async () => {
  const { result } = renderHook(() => useResetSettings(), { wrapper: Wrapper });
  await act(() => result.current(ALL_SECTIONS, "Einstellungen"));
  expect(sent("shortcuts.preset")).toEqual([]);
});

it("changes nothing in the app when the engine cannot save", async () => {
  engineAnswers("prefs.set");
  useEditorSettings.getState().change("timeline", { snapping: false });
  const { result } = renderHook(() => useResetSettings(), { wrapper: Wrapper });
  await act(() => result.current(["timeline"], "Timeline"));
  expect(useEditorSettings.getState().timeline.snapping).toBe(false);
  expect(toasts.success).not.toHaveBeenCalled();
  expect(toasts.error).toHaveBeenCalled();
});
