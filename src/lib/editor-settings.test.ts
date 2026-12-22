import { beforeEach, expect, it } from "vitest";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { DEFAULT_EDITOR_SETTINGS, readEditorSettings } from "./editor-settings";

const KEY = "l8editor:settings";

beforeEach(() => useEditorSettings.setState(DEFAULT_EDITOR_SETTINGS));

async function reload(stored: string) {
  localStorage.setItem(KEY, stored);
  await useEditorSettings.persist.rehydrate();
  return useEditorSettings.getState();
}

it("keeps changes across a restart", async () => {
  useEditorSettings.getState().change("project", { width: 1080, height: 1920, frameRate: 23.976 });
  const stored = localStorage.getItem(KEY) ?? "";
  useEditorSettings.setState(DEFAULT_EDITOR_SETTINGS);
  expect((await reload(stored)).project).toEqual({ ...DEFAULT_EDITOR_SETTINGS.project, width: 1080, height: 1920, frameRate: 23.976 });
});

it("repairs single broken values without losing the others", () => {
  const read = readEditorSettings({ project: { width: 1e9, height: "x", frameRate: 59.94, duration: -1, background: "red" }, export: { formats: [], bitrate: 8_000 }, updates: null });
  expect(read.project).toEqual({ ...DEFAULT_EDITOR_SETTINGS.project, frameRate: 59.94 });
  expect(read.export).toEqual({ ...DEFAULT_EDITOR_SETTINGS.export, bitrate: 8_000 });
  expect(read.updates).toEqual(DEFAULT_EDITOR_SETTINGS.updates);
});

it.each(["{broken", "[]", "null", '{"state":7,"version":1}', '{"state":{"project":{"width":640}},"version":0}'])("starts with usable settings from %s", async (stored) => {
  const state = await reload(stored);
  expect(readEditorSettings(state)).toMatchObject({ timeline: DEFAULT_EDITOR_SETTINGS.timeline });
  expect(typeof state.change).toBe("function");
});

it("restores only the chosen areas", () => {
  const { change, restore } = useEditorSettings.getState();
  change("timeline", { snapping: false });
  change("general", { startScreen: "last" });
  restore(["timeline"]);
  expect(useEditorSettings.getState()).toMatchObject({ timeline: DEFAULT_EDITOR_SETTINGS.timeline, general: { startScreen: "last" } });
});
