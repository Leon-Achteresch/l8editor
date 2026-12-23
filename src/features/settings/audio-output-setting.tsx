import { canChooseAudioOutput } from "@/editor/playback/lib/audio-output";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { useAudioOutputs } from "./hooks/use-audio-outputs";
import { SettingRow } from "./setting-row";
import { SettingSelect } from "./setting-select";

export function AudioOutputSetting() {
  const selected = useEditorSettings((state) => state.playback.audioOutput);
  const change = useEditorSettings((state) => state.change);
  const outputs = useAudioOutputs();
  if (!canChooseAudioOutput()) return <SettingRow id="playback.audioOutput" description="Folgt dem Ausgabegerät deines Systems." />;
  const missing = Boolean(selected.id) && !outputs?.some((output) => output.id === selected.id);
  const devices = [{ id: "", label: "Systemstandard" }, ...outputs ?? [], ...missing ? [selected] : []];
  return <SettingSelect id="playback.audioOutput" value={selected.id} options={devices.map(({ id, label }) => ({ value: id, label }))}
    description={missing && outputs ? "Nicht verbunden. Der Ton läuft über den Systemstandard." : undefined}
    onChange={(id) => {
      const audioOutput = devices.find((device) => device.id === id);
      if (audioOutput) change("playback", { audioOutput });
    }} />;
}
