import { expect, it } from "vitest";
import { DEFAULT_EDITOR_SETTINGS } from "@/lib/editor-settings";
import { DEFAULT_UI_PREFERENCES } from "@/stores/ui-store";
import { parseSettingsFile, portableEditorSettings, settingsFile } from "./settings-file";
import { PORTABLE_ENGINE_KEYS } from "./reset-settings";

const FILE = settingsFile({ appearance: DEFAULT_UI_PREFERENCES, editor: portableEditorSettings(DEFAULT_EDITOR_SETTINGS), engine: { "general.undoLevels": 50 }, shortcuts: null });

it("reads its own files back, also with a byte order mark", () => {
  expect(parseSettingsFile(JSON.stringify(FILE))).toEqual(FILE);
  expect(parseSettingsFile(`\uFEFF${JSON.stringify(FILE)}`)).toEqual(FILE);
});

it("never carries folders, recent projects, keys or a license", () => {
  for (const key of ["disk.diskCacheFolder", "disk.mediaCacheFolder", "autoSave.folder", "autoSave.location", "export.defaultOutputFolder"]) expect(PORTABLE_ENGINE_KEYS).not.toContain(key);
  const parsed = parseSettingsFile(JSON.stringify({ ...FILE, license: "secret", apiKey: "secret", engine: { "general.undoLevels": 7, recentProjects: ["/private"], "disk.diskCacheFolder": "/private", "scripting.allowNetwork": true } }));
  expect(parsed.engine).toEqual({ "general.undoLevels": 7 });
  expect(JSON.stringify(parsed)).not.toContain("secret");
});

it("leaves the sound device of this computer out", () => {
  const playback = { audioOutput: { id: "a1", label: "Kopfhörer" } };
  expect(JSON.stringify(portableEditorSettings({ ...DEFAULT_EDITOR_SETTINGS, playback }))).not.toContain("Kopfhörer");
  expect(parseSettingsFile(JSON.stringify({ ...FILE, editor: { ...FILE.editor, playback } })).editor).toEqual(FILE.editor);
});

it("replaces broken values with defaults and keeps the rest", () => {
  const parsed = parseSettingsFile(JSON.stringify({ ...FILE, appearance: { theme: "dark", scale: "riesig" }, editor: { project: { width: -5, height: 720 }, timeline: 3 }, engine: "kaputt", shortcuts: [] }));
  expect(parsed.appearance).toEqual({ ...DEFAULT_UI_PREFERENCES, theme: "dark" });
  expect(parsed.editor.project).toEqual({ ...DEFAULT_EDITOR_SETTINGS.project, height: 720 });
  expect(parsed.editor.timeline).toEqual(DEFAULT_EDITOR_SETTINGS.timeline);
  expect(parsed.engine).toEqual({});
  expect(parsed.shortcuts).toBeNull();
});

it.each(["", "{", "[]", "null", '{"format":"something-else","version":1}'])("rejects %j with a readable message", (text) => {
  expect(() => parseSettingsFile(text)).toThrow(/Einstellungsdatei/);
});

it("rejects oversized files before reading them", () => {
  expect(() => parseSettingsFile(" ".repeat(1_000_001))).toThrow(/zu groß/);
});
