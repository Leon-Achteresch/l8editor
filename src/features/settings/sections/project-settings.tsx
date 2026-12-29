import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { COMPOSITION_FORMATS } from "@/editor/composition/lib/composition-settings";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { EngineSettingsGate } from "../engine-settings-gate";
import { NumberField } from "../number-field";
import { SettingNumber } from "../setting-number";
import { SettingRow } from "../setting-row";
import { SettingSwitch } from "../setting-switch";

const CUSTOM_FORMAT = { value: "custom", label: "Benutzerdefiniert", disabled: true };

export function ProjectSettings() {
  const project = useEditorSettings((state) => state.project);
  const change = useEditorSettings((state) => state.change);
  const format = COMPOSITION_FORMATS.find((item) => item.width === project.width && item.height === project.height);
  return <>
    <SettingsGroup title="Bild">
      <SettingRow id="project.format" control={<StudioSelect aria-label="Format" value={format?.value ?? CUSTOM_FORMAT.value} options={[...COMPOSITION_FORMATS, CUSTOM_FORMAT]} onValueChange={(value) => {
        const next = COMPOSITION_FORMATS.find((item) => item.value === value);
        if (next) change("project", { width: next.width, height: next.height });
      }} />}>
        <div className="setting-fields">
          <NumberField label="Breite" unit="px" min={4} max={30_000} value={project.width} onChange={(width) => change("project", { width })} />
          <span aria-hidden="true">×</span>
          <NumberField label="Höhe" unit="px" min={4} max={30_000} value={project.height} onChange={(height) => change("project", { height })} />
        </div>
      </SettingRow>
      <SettingRow id="project.background" control={<Input type="color" className="setting-color" aria-label="Hintergrund" value={project.background} onChange={(event) => change("project", { background: event.target.value })} />} />
    </SettingsGroup>
    <SettingsGroup title="Zeit">
      <SettingNumber id="project.frameRate" value={project.frameRate} min={1} max={240} step={0.001} unit="fps" onChange={(frameRate) => change("project", { frameRate })} />
      <SettingNumber id="project.duration" value={project.duration} min={1} max={86_400} step={0.1} unit="s" onChange={(duration) => change("project", { duration })} />
    </SettingsGroup>
    <EngineSettingsGate title="Projektdatei">{(engine) => <SettingsGroup title="Projektdatei">
      <SettingSwitch id="project.compactProjectFiles" checked={engine.settings.project.compactProjectFiles} onChange={(value) => engine.change({ "project.compactProjectFiles": value })} />
    </SettingsGroup>}</EngineSettingsGate>
  </>;
}
