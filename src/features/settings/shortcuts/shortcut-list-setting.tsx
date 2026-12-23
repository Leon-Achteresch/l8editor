import { useState } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingRow } from "../setting-row";
import { ShortcutRow } from "./shortcut-row";
import { filterShortcuts, groupShortcuts } from "./lib/shortcut-entries";
import type { ShortcutFilter, ShortcutListSettingProps } from "./types/shortcut-table";

const PAGE = 150;
const EMPTY: Record<ShortcutFilter, string> = {
  assigned: "Kein Befehl gefunden.", all: "Kein Befehl gefunden.", changed: "Nichts geändert.", conflicts: "Keine Konflikte.",
};

export function ShortcutListSetting({ entries, onAssign, owners, children }: ShortcutListSettingProps) {
  const [filter, setFilter] = useState<ShortcutFilter>("assigned");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const conflicts = filterShortcuts(entries, "conflicts", "").length;
  const filters: { value: ShortcutFilter; label: string }[] = [
    { value: "assigned", label: "Belegte Befehle" }, { value: "changed", label: "Geänderte" }, { value: "conflicts", label: `Konflikte (${conflicts})` }, { value: "all", label: "Alle Befehle" },
  ];
  const found = filterShortcuts(entries, filter, query);
  return <>
    <SettingsGroup title="Belegung">
      {children}
      <SettingRow id="shortcuts.list" control={<StudioSelect aria-label="Anzeigen" value={filter} options={filters} onValueChange={(value) => {
        const next = filters.find((option) => option.value === value);
        if (next) { setFilter(next.value); setLimit(PAGE); }
      }} />}>
        <Input type="search" aria-label="Befehl oder Taste suchen" placeholder="Befehl oder Taste suchen …" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(PAGE); }} />
        <p role="status">{found.length ? `${found.length} ${found.length === 1 ? "Befehl" : "Befehle"}` : EMPTY[query.trim() ? "all" : filter]}</p>
      </SettingRow>
    </SettingsGroup>
    {groupShortcuts(found.slice(0, limit)).map((group) => <SettingsGroup key={group.title} title={group.title}>
      {group.entries.map((entry) => <ShortcutRow key={entry.command.key} entry={entry} onAssign={onAssign} owners={owners} />)}
    </SettingsGroup>)}
    {found.length > limit && <Button variant="secondary" className="shortcut-more" onClick={() => setLimit(limit + PAGE)}>Weitere anzeigen</Button>}
  </>;
}
