import { SETTINGS_SECTIONS } from "./sections";
import type { SettingsSectionId } from "../types/setting";

const FORMER_SECTIONS: Record<string, SettingsSectionId> = { health: "desktop", updates: "desktop" };

export function settingsSection(name: string): SettingsSectionId {
  return SETTINGS_SECTIONS.find((section) => section.id === name)?.id ?? FORMER_SECTIONS[name] ?? "general";
}
