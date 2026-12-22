import { SettingsGroup } from "@/features/preferences/settings-group";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { EngineSettingsGate } from "../engine-settings-gate";
import { SettingNumber } from "../setting-number";
import { SettingRow } from "../setting-row";
import { SettingSwitch } from "../setting-switch";
import { DiskCacheSettings } from "../disk-cache-settings";
import { formatBytes } from "../lib/format-bytes";
import { currentProfile, PERFORMANCE_PROFILES, recommendedProfile } from "../lib/performance-profiles";
import { useStorageInfo } from "../hooks/use-storage-info";

const CACHE_MB = { min: 64, max: 65_536, unit: "MB" };

export function StorageSettings() {
  const { info, clear, clearing } = useStorageInfo();
  const memory = info?.memory;
  const recommended = recommendedProfile(memory?.totalBytes);
  return <EngineSettingsGate title="Leistung">{({ settings, change }) => {
    const profile = currentProfile(settings);
    return <>
      <SettingsGroup title="Leistung">
        <SettingRow id="storage.profile" description={recommended && memory?.totalBytes ? `${formatBytes(memory.totalBytes)} Arbeitsspeicher. Empfohlen: ${recommended.label}.` : undefined}
          control={<StudioSelect aria-label="Leistungsprofil" value={profile?.value ?? "custom"} options={[...PERFORMANCE_PROFILES, { value: "custom", label: "Eigene Werte", disabled: true }]} onValueChange={(value) => {
            const next = PERFORMANCE_PROFILES.find((candidate) => candidate.value === value);
            if (next) change(next.values);
          }} />} />
      </SettingsGroup>
      <SettingsGroup title="Arbeitsspeicher">
        <SettingNumber id="memory.layerCacheMb" {...CACHE_MB} value={settings.memory.layerCacheMb} onChange={(value) => change({ "memory.layerCacheMb": value })} />
        <SettingNumber id="memory.mediaCacheMb" {...CACHE_MB} value={settings.memory.mediaCacheMb} onChange={(value) => change({ "memory.mediaCacheMb": value })} />
        <SettingNumber id="memory.ramReservedGb" min={0} max={256} unit="GB" value={settings.memory.ramReservedGb} onChange={(value) => change({ "memory.ramReservedGb": value })}
          description={memory?.capped ? `Begrenzt den Speicher für Ebenen und Medien gerade auf ${formatBytes(memory.cacheBytes)}.` : undefined} />
        <SettingSwitch id="memory.reduceCacheWhenLow" checked={settings.memory.reduceCacheWhenLow} onChange={(value) => change({ "memory.reduceCacheWhenLow": value })}
          description={memory?.reduced ? "Gerade aktiv, weil wenig Arbeitsspeicher frei ist." : undefined} />
      </SettingsGroup>
      <DiskCacheSettings settings={settings} change={change} disk={info?.disk} clearing={clearing} onClear={clear} />
    </>;
  }}</EngineSettingsGate>;
}
