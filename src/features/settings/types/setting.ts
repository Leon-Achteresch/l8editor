import type { SETTINGS } from "../lib/catalogue";
import type { SETTINGS_SECTIONS } from "../lib/sections";

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];
export type SettingId = keyof typeof SETTINGS;
export interface SettingText {
  section: SettingsSectionId;
  title: string;
  description?: string;
  keywords?: string;
  engine?: true;
  also?: readonly string[];
  local?: true;
}
