import { SettingsGroup } from "@/features/preferences/settings-group";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { EngineSettingsGate } from "../engine-settings-gate";
import { SettingLength } from "../setting-length";
import { SettingSelect } from "../setting-select";
import { SettingSwitch } from "../setting-switch";
import { CLIP_START_OPTIONS, WHEEL_OPTIONS } from "../lib/setting-options";

const DEFAULT_TEXT_SECONDS = 5;

export function TimelineSettings() {
  const timeline = useEditorSettings((state) => state.timeline);
  const change = useEditorSettings((state) => state.change);
  return <>
    <SettingsGroup title="Bedienung">
      <SettingSwitch id="timeline.snapping" checked={timeline.snapping} onChange={(snapping) => change("timeline", { snapping })} />
      <SettingSelect id="timeline.wheel" value={timeline.wheel} options={WHEEL_OPTIONS} onChange={(wheel) => change("timeline", { wheel })} />
    </SettingsGroup>
    <EngineSettingsGate title="Neue Ebenen">{(engine) => <SettingsGroup title="Neue Ebenen">
      <SettingSelect id="general.createLayersAtCompStart" value={engine.settings.general.createLayersAtCompStart ? "start" : "playhead"} options={CLIP_START_OPTIONS}
        onChange={(value) => engine.change({ "general.createLayersAtCompStart": value === "start" })} />
      <SettingLength id="import.stillFootage" fixed={engine.settings.import.stillFootage === "seconds"} seconds={engine.settings.import.stillSeconds}
        onFixed={(fixed) => engine.change({ "import.stillFootage": fixed ? "seconds" : "compLength" })} onSeconds={(seconds) => engine.change({ "import.stillSeconds": seconds })} />
      <SettingLength id="timeline.textSeconds" fixed={timeline.textSeconds > 0} seconds={timeline.textSeconds || DEFAULT_TEXT_SECONDS}
        onFixed={(fixed) => change("timeline", { textSeconds: fixed ? DEFAULT_TEXT_SECONDS : 0 })} onSeconds={(textSeconds) => change("timeline", { textSeconds })} />
    </SettingsGroup>}</EngineSettingsGate>
  </>;
}
