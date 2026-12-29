import { Button } from "@/components/ui/button";
import { FileButton } from "@/components/interaction/FileButton";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { isTauri } from "@tauri-apps/api/core";
import { ResetAllSettings } from "./reset-all-settings";
import { SettingRow } from "./setting-row";
import { useSettingsTransfer } from "./hooks/use-settings-transfer";

export function SettingsTransfer() {
  const { busy, exportSettings, importSettings } = useSettingsTransfer();
  return <SettingsGroup title="Übertragen und zurücksetzen">
    {isTauri() && <SettingRow id="general.settingsFile" control={<div className="settings-actions">
      <FileButton label="Einstellungen importieren" text="Importieren …" accept=".json,application/json" disabled={busy} onFile={(file) => void importSettings(file)} />
      <Button variant="secondary" size="sm" disabled={busy} onClick={() => void exportSettings()}>Exportieren …</Button>
    </div>} />}
    <ResetAllSettings />
  </SettingsGroup>;
}
