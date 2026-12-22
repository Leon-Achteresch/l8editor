import { AppearanceSettings } from "@/features/preferences/appearance-settings";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { isTauri } from "@tauri-apps/api/core";
import { UI_SCALE, useUiStore } from "@/stores/ui-store";
import { SettingNumber } from "../setting-number";
import { SettingRow } from "../setting-row";
import { SettingSelect } from "../setting-select";
import { SettingSwitch } from "../setting-switch";
import { DENSITY_OPTIONS, MOTION_OPTIONS } from "../lib/setting-options";

export function AppearanceSection() {
  const { density, motion, scale, explainTerms, change } = useUiStore();
  return <>
    <SettingsGroup title="Farben">
      <SettingRow id="appearance.theme"><AppearanceSettings layout="previews" /></SettingRow>
    </SettingsGroup>
    <SettingsGroup title="Oberfläche">
      {isTauri() && <SettingNumber id="appearance.scale" value={scale} {...UI_SCALE} unit="%" onChange={(value) => change({ scale: value })} />}
      <SettingSelect id="appearance.density" value={density} options={DENSITY_OPTIONS} onChange={(value) => change({ density: value })} />
      <SettingSelect id="appearance.motion" value={motion} options={MOTION_OPTIONS} onChange={(value) => change({ motion: value })} />
    </SettingsGroup>
    <SettingsGroup title="Hilfe">
      <SettingSwitch id="appearance.explainTerms" checked={explainTerms} onChange={(value) => change({ explainTerms: value })} />
    </SettingsGroup>
  </>;
}
