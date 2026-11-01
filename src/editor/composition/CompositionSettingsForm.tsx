import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { COMPOSITION_FORMATS } from "./lib/composition-settings";
import { useCompositionSettings } from "./hooks/use-composition-settings";
import type { CompositionSettingsFormProps } from "./types/composition-settings";

export function CompositionSettingsForm(props: CompositionSettingsFormProps) {
  const { busy } = props;
  const { draft, dirty, error, format, change, changeFormat, save } = useCompositionSettings(props);
  return <form className="composition-settings-form" aria-label="Kompositionseinstellungen" onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <label><span>Name</span><Input aria-label="Kompositionsname" value={draft.name} disabled={busy} onChange={(event) => change("name", event.target.value)} required /></label>
    <label><span>Format</span><StudioSelect aria-label="Bildformat" value={format} disabled={busy} onValueChange={changeFormat}
      options={[...COMPOSITION_FORMATS, { value: "custom", label: "Benutzerdefiniert", disabled: true }]} /></label>
    <div className="composition-size-row"><span>Größe</span><div><Input aria-label="Kompositionsbreite" type="number" min={4} max={30000} step={1} value={draft.width} disabled={busy} required onChange={(event) => change("width", event.target.value)} /><span aria-hidden="true">×</span><Input aria-label="Kompositionshöhe" type="number" min={4} max={30000} step={1} value={draft.height} disabled={busy} required onChange={(event) => change("height", event.target.value)} /></div></div>
    <label><span>Bildrate</span><div className="composition-setting-unit"><Input aria-label="Kompositions-FPS" type="number" min={0.001} max={1000} step="any" value={draft.frameRate} disabled={busy} required onChange={(event) => change("frameRate", event.target.value)} /><span>fps</span></div></label>
    <label><span>Dauer</span><div className="composition-setting-unit"><Input aria-label="Kompositionsdauer" type="number" min={0} step="any" value={draft.duration} disabled={busy} required onChange={(event) => change("duration", event.target.value)} /><span>s</span></div></label>
    {error && <p role="alert">{error}</p>}
    <footer><Button type="submit" variant="secondary" size="xs" disabled={busy || !dirty}>Übernehmen</Button></footer>
  </form>;
}
