import { SettingsGroup } from "@/features/preferences/settings-group";
import { BackupList } from "../backup-list";
import { EngineSettingsGate } from "../engine-settings-gate";
import { SettingFolder } from "../setting-folder";
import { SettingNumber } from "../setting-number";
import { SettingSwitch } from "../setting-switch";

export function BackupSettings() {
  return <EngineSettingsGate title="Sicherungen">{({ settings: { autoSave, startup }, change }) => <>
    <SettingsGroup title="Automatisch sichern">
      <SettingSwitch id="autoSave.enabled" checked={autoSave.enabled} onChange={(value) => change({ "autoSave.enabled": value })} />
      {autoSave.enabled && <>
        <SettingNumber id="autoSave.intervalMinutes" min={1} max={240} unit="min" value={autoSave.intervalMinutes} onChange={(value) => change({ "autoSave.intervalMinutes": value })} />
        <SettingNumber id="autoSave.maxVersions" min={1} max={99} value={autoSave.maxVersions} onChange={(value) => change({ "autoSave.maxVersions": value })} />
        <SettingFolder id="autoSave.folder" value={autoSave.location === "custom" ? autoSave.folder : ""} fallback="Neben der Projektdatei"
          onChange={(folder) => change({ "autoSave.folder": folder, "autoSave.location": folder ? "custom" : "nextToProject" })} />
        <SettingSwitch id="autoSave.saveOnRenderStart" checked={autoSave.saveOnRenderStart} onChange={(value) => change({ "autoSave.saveOnRenderStart": value })} />
      </>}
    </SettingsGroup>
    <SettingsGroup title="Wiederherstellen">
      <SettingSwitch id="startup.offerCrashRecovery" checked={startup.offerCrashRecovery} onChange={(value) => change({ "startup.offerCrashRecovery": value })} />
      <BackupList />
    </SettingsGroup>
  </>}</EngineSettingsGate>;
}
