import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingFolder } from "./setting-folder";
import { SettingNumber } from "./setting-number";
import { SettingRow } from "./setting-row";
import { SettingSwitch } from "./setting-switch";
import { cacheFolders } from "./lib/cache-folders";
import { formatBytes } from "./lib/format-bytes";
import type { DiskCacheSettingsProps } from "./types/storage";

export function DiskCacheSettings({ settings: { disk: settings }, change, disk, clearing, onClear }: DiskCacheSettingsProps) {
  return <SettingsGroup title="Festplatte">
    <SettingSwitch id="disk.diskCacheEnabled" checked={settings.diskCacheEnabled} onChange={(value) => change({ "disk.diskCacheEnabled": value })} />
    {settings.diskCacheEnabled && <>
      <SettingNumber id="disk.diskCacheMaxGb" min={1} max={10_000} unit="GB" value={settings.diskCacheMaxGb} onChange={(value) => change({ "disk.diskCacheMaxGb": value })} />
      <SettingFolder id="disk.diskCacheFolder" value={settings.diskCacheFolder} fallback={disk?.folder ?? "Standardordner"} onChange={(folder) => change(cacheFolders(folder))}>
        {disk?.unavailable && <p role="alert">In diesen Ordner lässt sich nicht schreiben. Bitte einen anderen wählen oder Platz schaffen.</p>}
      </SettingFolder>
    </>}
    <SettingRow id="storage.clear" description={disk ? `${formatBytes(disk.bytes)} belegt. Projekte und Medien bleiben erhalten.` : undefined}
      control={<Button variant="secondary" size="sm" disabled={clearing} onClick={onClear}>{clearing ? "Wird geleert …" : "Leeren"}</Button>} />
  </SettingsGroup>;
}
