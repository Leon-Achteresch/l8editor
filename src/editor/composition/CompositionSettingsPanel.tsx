import "./composition-settings.css";
import { CompositionSettingsForm } from "./CompositionSettingsForm";
import type { CompositionSettingsPanelProps } from "./types/composition-settings";

export function CompositionSettingsPanel({ comp, ...props }: CompositionSettingsPanelProps) {
  return <section className="composition-settings-panel" aria-label="Kompositionseinstellungen">
    <div className="reference-panel-heading"><h2>Komposition</h2></div>
    {comp ? <CompositionSettingsForm key={JSON.stringify([comp.id, comp.name, comp.width, comp.height, comp.frameRate, comp.duration])} comp={comp} {...props} />
      : <p className="composition-settings-empty">Öffne eine Komposition, um Format, Bildrate und Dauer festzulegen.</p>}
  </section>;
}
