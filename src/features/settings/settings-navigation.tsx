import { SelectionIndicator } from "@/components/motion/selection-indicator";
import { SETTINGS_SECTIONS } from "./lib/sections";
import { settingsLink } from "./lib/settings-link";
import type { SettingsNavigationProps } from "./types/controls";

export function SettingsNavigation({ section, onSelect }: SettingsNavigationProps) {
  return <nav className="settings-navigation" aria-label="Einstellungsbereiche">
    {SETTINGS_SECTIONS.map(({ id, label, icon: Icon }) => <a key={id} href={settingsLink(id)} aria-current={section === id ? "page" : undefined} onClick={onSelect}>
      {section === id && <SelectionIndicator layoutId="settings-section" />}
      <Icon size={14} strokeWidth={1.75} aria-hidden="true" /><span>{label}</span>
    </a>)}
  </nav>;
}
