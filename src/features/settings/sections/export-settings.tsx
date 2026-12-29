import { AUDIO_OPTIONS, CHANNEL_OPTIONS, PRORES_OPTIONS, QUALITY_OPTIONS, RESOLUTION_OPTIONS, SAMPLE_RATE_OPTIONS } from "@/editor/export/lib/export-option-labels";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { EngineSettingsGate } from "../engine-settings-gate";
import { ExportFormatSetting } from "../export-format-setting";
import { SettingFolder } from "../setting-folder";
import { SettingNumber } from "../setting-number";
import { SettingSelect } from "../setting-select";
import { SettingSwitch } from "../setting-switch";
import type { EditorSettings } from "@/types/editor-settings";

export function ExportSettings() {
  const options = useEditorSettings((state) => state.export);
  const changeSettings = useEditorSettings((state) => state.change);
  const change = (values: Partial<EditorSettings["export"]>) => changeSettings("export", values);
  return <>
    <EngineSettingsGate title="Ziel">{(engine) => <SettingsGroup title="Ziel">
      <SettingFolder id="export.defaultOutputFolder" value={engine.settings.export.defaultOutputFolder} fallback="Bei jedem Export wählen" onChange={(folder) => engine.change({ "export.defaultOutputFolder": folder })} />
      <ExportFormatSetting />
    </SettingsGroup>}</EngineSettingsGate>
    <SettingsGroup title="Bild">
      <SettingSelect id="export.resolution" value={options.resolution} options={RESOLUTION_OPTIONS} onChange={(resolution) => change({ resolution })} />
      <SettingNumber id="export.frameRate" value={options.frameRate} min={1} max={240} step={0.001} unit="fps" emptyLabel="Wie Komposition" onChange={(frameRate) => change({ frameRate })} />
      <SettingSelect id="export.quality" value={options.quality} options={QUALITY_OPTIONS} onChange={(quality) => change({ quality })} />
      <SettingNumber id="export.bitrate" value={options.bitrate} min={50} max={500_000} step={50} unit="kbit/s" onChange={(bitrate) => change({ bitrate })} />
      <SettingSelect id="export.proresProfile" value={options.proresProfile} options={PRORES_OPTIONS} onChange={(proresProfile) => change({ proresProfile })} />
      <SettingSwitch id="export.motionBlur" checked={options.motionBlur} onChange={(motionBlur) => change({ motionBlur })} />
      <SettingSwitch id="export.transparency" checked={options.transparency} onChange={(transparency) => change({ transparency })} />
    </SettingsGroup>
    <SettingsGroup title="Audio">
      <SettingSelect id="export.audio" value={options.audio} options={AUDIO_OPTIONS} onChange={(audio) => change({ audio })} />
      <SettingSelect id="export.sampleRate" value={options.sampleRate} options={SAMPLE_RATE_OPTIONS} onChange={(sampleRate) => change({ sampleRate })} />
      <SettingSelect id="export.audioChannels" value={options.audioChannels} options={CHANNEL_OPTIONS} onChange={(audioChannels) => change({ audioChannels })} />
    </SettingsGroup>
  </>;
}
