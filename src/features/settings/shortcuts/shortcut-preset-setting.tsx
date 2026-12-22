import { FileButton } from "@/components/interaction/FileButton";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingRow } from "../setting-row";
import { DEFAULT_PRESET, presetOptions } from "./lib/shortcut-presets";
import type { ShortcutPresetSettingProps } from "./types/shortcut-table";

export function ShortcutPresetSetting({ list, busy, onSelect, onImport, onExport, onDelete }: ShortcutPresetSettingProps) {
  return <SettingsGroup title="Vorlage">
    <SettingRow id="shortcuts.preset" control={<StudioSelect aria-label="Vorlage" value={list.preset} options={presetOptions(list.presets)} disabled={busy} onValueChange={onSelect} />}>
      <div className="settings-actions">
        {list.preset !== DEFAULT_PRESET && <Button variant="ghost" size="sm" disabled={busy} onClick={onDelete}>Vorlage löschen</Button>}
        <FileButton label="Tastenkürzel importieren" text="Importieren …" accept=".json,application/json" disabled={busy} onFile={onImport} />
        <Button variant="secondary" size="sm" disabled={busy} onClick={onExport}>Exportieren …</Button>
      </div>
    </SettingRow>
  </SettingsGroup>;
}
