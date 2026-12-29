import { SETTINGS } from "./catalogue";
import { SETTINGS_SECTIONS } from "./sections";
import type { SettingId, SettingText } from "../types/setting";

const fold = (text: string) => text.toLocaleLowerCase("de").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ß", "ss");

export const SETTING_ENTRIES = Object.entries(SETTINGS) as [SettingId, SettingText][];

const INDEX = SETTING_ENTRIES.map(([id, setting]) => {
  const label = SETTINGS_SECTIONS.find((section) => section.id === setting.section)?.label ?? "";
  return { id, setting, title: fold(setting.title), text: fold([setting.title, setting.description, setting.keywords, label].join(" ")) };
});

export function searchSettings(query: string) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return INDEX.filter((entry) => words.every((word) => entry.text.includes(word)))
    .sort((a, b) => Number(b.title.includes(words[0] ?? "")) - Number(a.title.includes(words[0] ?? "")))
    .map(({ id, setting }) => ({ id, ...setting }));
}
