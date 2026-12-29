import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { COMPOSITION_FORMATS } from "./lib/composition-settings";
import type { CompositionSettingsFieldsProps } from "./types/composition-settings-fields";

export function CompositionSettingsFields({ draft, busy, format, change, changeFormat, autoFocus, invalid = [] }: CompositionSettingsFieldsProps) {
  return <>
    <label><span>Name</span><Input aria-label="Kompositionsname" aria-invalid={invalid.includes("name") || undefined} autoFocus={autoFocus} value={draft.name} disabled={busy} onChange={(event) => change("name", event.target.value)} required /></label>
    <label {...guideAnchor("comp.format")}><span>Format</span><StudioSelect aria-label="Bildformat" value={format} disabled={busy} onValueChange={changeFormat}
      options={[...COMPOSITION_FORMATS, { value: "custom", label: "Benutzerdefiniert", disabled: true }]} /></label>
    <div className="composition-size-row"><span>Größe</span><div><Input aria-label="Kompositionsbreite" aria-invalid={invalid.includes("width") || undefined} type="number" min={4} max={30000} step={1} value={draft.width} disabled={busy} required onChange={(event) => change("width", event.target.value)} /><span aria-hidden="true">×</span><Input aria-label="Kompositionshöhe" aria-invalid={invalid.includes("height") || undefined} type="number" min={4} max={30000} step={1} value={draft.height} disabled={busy} required onChange={(event) => change("height", event.target.value)} /></div></div>
    <label><GlossaryTerm>Bildrate</GlossaryTerm><div className="composition-setting-unit"><Input aria-label="Kompositionsbildrate" aria-invalid={invalid.includes("frameRate") || undefined} type="number" min={0.001} max={1000} step="any" value={draft.frameRate} disabled={busy} required onChange={(event) => change("frameRate", event.target.value)} /><span>fps</span></div></label>
    <label {...guideAnchor("comp.duration")}><span>Dauer</span><div className="composition-setting-unit"><Input aria-label="Kompositionsdauer" aria-invalid={invalid.includes("duration") || undefined} type="number" min={0} step="any" value={draft.duration} disabled={busy} required onChange={(event) => change("duration", event.target.value)} /><span>s</span></div></label>
  </>;
}
