import { ChevronRight } from "lucide-react";
import { searchSettings } from "./lib/search-settings";
import { SETTINGS_SECTIONS } from "./lib/sections";
import { settingsLink } from "./lib/settings-link";
import type { SettingsSearchResultsProps } from "./types/controls";

export function SettingsSearchResults({ query, onSelect }: SettingsSearchResultsProps) {
  const results = searchSettings(query);
  return <section className="settings-results" aria-label="Suchergebnisse">
    <p className="settings-meta" role="status">{results.length === 1 ? "1 Treffer" : `${results.length} Treffer`} für „{query.trim()}“</p>
    <ul>{results.map((result) => <li key={result.id}>
      <a href={settingsLink(result.section, result.id)} onClick={onSelect}>
        <span className="settings-row-text"><strong>{result.title}</strong><span>{SETTINGS_SECTIONS.find((section) => section.id === result.section)?.label}</span></span>
        <ChevronRight size={14} aria-hidden="true" />
      </a>
    </li>)}</ul>
  </section>;
}
