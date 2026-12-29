import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { AudioOutputSetting } from "../audio-output-setting";
import { EngineSettingsGate } from "../engine-settings-gate";
import { NumberField } from "../number-field";
import { SettingRow } from "../setting-row";
import { SettingSelect } from "../setting-select";
import { AFTER_STOP_OPTIONS, SKIP_OPTIONS } from "../lib/setting-options";

const ROLL = { min: 0, max: 60, step: 0.1, unit: "s" };

export function PlaybackSettings() {
  return <>
  <EngineSettingsGate title="Vorschau">{({ settings: { preview: { spacebar } }, change }) => <SettingsGroup title="Vorschau">
    <SettingSelect id="preview.spacebar.moveTimeToPreviewTime" value={spacebar.moveTimeToPreviewTime ? "stay" : "return"} options={AFTER_STOP_OPTIONS}
      onChange={(value) => change({ "preview.spacebar.moveTimeToPreviewTime": value === "stay" })} />
    <SettingSelect id="preview.spacebar.skip" value={spacebar.skip} options={SKIP_OPTIONS} onChange={(value) => change({ "preview.spacebar.skip": value })} />
    <SettingRow id="preview.spacebar.preRoll" control={<div className="setting-fields">
      <NumberField label="Vorlauf" {...ROLL} value={spacebar.preRoll} onChange={(value) => change({ "preview.spacebar.preRoll": value })} />
      <NumberField label="Nachlauf" {...ROLL} value={spacebar.postRoll} onChange={(value) => change({ "preview.spacebar.postRoll": value })} />
    </div>} />
    <SettingRow id="playback.viewer" control={<Button asChild variant="secondary" size="sm"><a href="#/">Zur Vorschau</a></Button>} />
  </SettingsGroup>}</EngineSettingsGate>
  <SettingsGroup title="Audio"><AudioOutputSetting /></SettingsGroup>
  </>;
}
