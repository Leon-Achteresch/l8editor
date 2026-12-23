import { SettingsGroup } from "@/features/preferences/settings-group";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { EngineSettingsGate } from "../engine-settings-gate";
import { SettingNumber } from "../setting-number";
import { SettingSelect } from "../setting-select";
import { SettingSwitch } from "../setting-switch";
import { SettingsTransfer } from "../settings-transfer";
import { START_SCREEN_OPTIONS } from "../lib/setting-options";

export function GeneralSettings() {
  const startScreen = useEditorSettings((state) => state.general.startScreen);
  const collaboration = useEditorSettings((state) => state.general.collaboration);
  const change = useEditorSettings((state) => state.change);
  return <>
    <SettingsGroup title="Start">
      <SettingSelect id="general.startScreen" value={startScreen} options={START_SCREEN_OPTIONS} onChange={(next) => change("general", { startScreen: next })} />
    </SettingsGroup>
    <EngineSettingsGate title="Bearbeiten">{(engine) => <SettingsGroup title="Bearbeiten">
      <SettingNumber id="general.undoLevels" value={engine.settings.general.undoLevels} min={1} max={99} onChange={(value) => engine.change({ "general.undoLevels": value })} />
    </SettingsGroup>}</EngineSettingsGate>
    <SettingsGroup title="Zusammenarbeit">
      <SettingSwitch id="general.collaboration" checked={collaboration} onChange={(next) => change("general", { collaboration: next })} />
    </SettingsGroup>
    <SettingsTransfer />
  </>;
}
