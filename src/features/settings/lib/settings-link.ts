import type { SettingId, SettingsSectionId } from "../types/setting";

export function settingsLink(section: SettingsSectionId, setting?: SettingId) {
  return `#/settings/${section}${setting ? `?setting=${encodeURIComponent(setting)}` : ""}`;
}
