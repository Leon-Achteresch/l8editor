import { SETTING_ENTRIES } from "./search-settings";
import { SETTINGS_SECTIONS } from "./sections";
import type { EditorSettingsSection } from "@/types/editor-settings";
import type { SettingText, SettingsSectionId } from "../types/setting";

const LOCAL_SECTIONS: Partial<Record<SettingsSectionId, EditorSettingsSection>> = {
  general: "general", project: "project", timeline: "timeline", playback: "playback", export: "export", desktop: "updates",
};

export const ALL_SECTIONS = SETTINGS_SECTIONS.map((section) => section.id).filter((section) => section !== "shortcuts");

function keysOf(id: string, setting: SettingText) {
  return [...(setting.engine ? [id] : []), ...(setting.also ?? [])];
}

export function engineKeys(sections: readonly SettingsSectionId[]) {
  return [...new Set(SETTING_ENTRIES.filter(([, setting]) => sections.includes(setting.section)).flatMap(([id, setting]) => keysOf(id, setting)))];
}

export const PORTABLE_ENGINE_KEYS = [...new Set(SETTING_ENTRIES.filter(([, setting]) => !setting.local).flatMap(([id, setting]) => keysOf(id, setting)))];

export function localSections(sections: readonly SettingsSectionId[]) {
  return sections.flatMap((section) => LOCAL_SECTIONS[section] ?? []);
}

export function hasResettableSettings(section: SettingsSectionId) {
  return section === "appearance" || section === "shortcuts" || localSections([section]).length > 0 || engineKeys([section]).length > 0;
}
