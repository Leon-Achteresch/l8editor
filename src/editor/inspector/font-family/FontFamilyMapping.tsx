import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { useFontFamilyMapping } from "./hooks/use-font-family-mapping";
import type { FontFamilyMappingProps } from "./types/font-family";

export function FontFamilyMapping(props: FontFamilyMappingProps) {
  const mapping = useFontFamilyMapping(props);
  return <div className="font-family-mapping">
    <p>Eine Textebene · Grundwert + {props.plan.keys} Text-Keyframes. Zuordnung gilt für alle Textabschnitte des jeweiligen Ausgangsschnitts.</p>
    <label>Zielfamilie<StudioSelect aria-label="Zielfamilie" value={mapping.family} disabled={mapping.disabled} onValueChange={mapping.selectFamily}
      options={[{ value: "", label: "Familie wählen", disabled: true }, ...props.plan.families.map(item => ({ value: item.family, label: item.family }))]} /></label>
    {props.plan.sources.map(source => <label key={source.id}>
      <span>{source.family || "(ohne Familie)"} · {source.style || "(ohne Schnitt)"}</span>
      <StudioSelect aria-label={`Zielschnitt für ${source.family} ${source.style}`} value={mapping.choices[source.id] ?? ""} disabled={mapping.disabled || !mapping.family} onValueChange={value => mapping.selectStyle(source.id, value)}
        options={[{ value: "", label: "Schnitt zuordnen", disabled: true }, ...mapping.styles.map(style => ({ value: style, label: style }))]} />
      {mapping.family && !mapping.styles.includes(source.style) && <small>Kein gleichnamiger Schnitt. Bewusst zuordnen.</small>}
    </label>)}
    <label className="font-family-confirm"><Checkbox checked={mapping.confirmed} disabled={mapping.disabled || !mapping.complete} onCheckedChange={value => mapping.setConfirmed(value === true)} />Basis und alle Text-Keyframes dieser Ebene ändern</label>
    <Button size="sm" variant="secondary" disabled={mapping.disabled || !mapping.complete || !mapping.confirmed} onClick={() => { void mapping.apply(); }}>Schriftzuordnung anwenden</Button>
    <Button size="sm" variant="ghost" disabled={mapping.disabled} onClick={() => mapping.selectFamily("")}>Zuordnung verwerfen</Button>
    <p className="muted">Text, übrige Formatierung und Keyframes bleiben erhalten. Schriftmetriken und Umbruch können sich ändern. Keine Glyphen- oder Layoutgarantie.</p>
    {mapping.pending && <p role="status">Schriftwechsel wird angewendet …</p>}
    {mapping.error && <p role="alert">{mapping.error}</p>}
    {mapping.message && <p role="status">{mapping.message}</p>}
  </div>;
}
