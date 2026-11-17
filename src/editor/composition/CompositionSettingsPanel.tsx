import "./composition-settings.css";
import { SubtitleImportPanel } from "./subtitles/SubtitleImportPanel";
import { CompositionSettingsForm } from "./CompositionSettingsForm";
import type { CompositionSettingsPanelProps } from "./types/composition-settings";

export function CompositionSettingsPanel({ comp, generation = 0, revision = 0, ...props }: CompositionSettingsPanelProps) {
  return <section className="composition-settings-panel" aria-label="Kompositionseinstellungen">
    {comp ? <><CompositionSettingsForm key={comp.id} comp={comp} {...props} /><SubtitleImportPanel comp={comp} generation={generation} revision={revision} {...props} /></>
      : <p className="composition-settings-empty">Öffne eine Komposition, um Format, Bildrate und Dauer festzulegen.</p>}
  </section>;
}
