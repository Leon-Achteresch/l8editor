import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import { errorMessage } from "@/lib/error-message";
import { isTauri } from "@tauri-apps/api/core";
import { ShortcutListSetting } from "./shortcut-list-setting";
import { ShortcutPresetSetting } from "./shortcut-preset-setting";
import { useShortcuts } from "./hooks/use-shortcuts";

export function ShortcutSettings() {
  const { list, entries, error, retry, busy, assign, owners, select, remove, importFile, exportFile } = useShortcuts();
  if (list) return <>
    <ShortcutPresetSetting list={list} busy={busy} onSelect={select} onImport={importFile} onExport={() => void exportFile()} onDelete={remove} />
    <ShortcutListSetting entries={entries} onAssign={assign} owners={owners} />
  </>;
  return <SettingsGroup title="Tastenkürzel">
    {!isTauri() ? <SettingsRow title="In der Desktop-App verfügbar." />
      : error ? <SettingsRow title="Tastenkürzel konnten nicht geladen werden." description={<span role="alert">{errorMessage(error, "Unbekannter Fehler.")}</span>}
        control={<Button variant="secondary" size="sm" onClick={() => void retry()}>Erneut versuchen</Button>} />
      : <SettingsRow title="Wird geladen …" />}
  </SettingsGroup>;
}
