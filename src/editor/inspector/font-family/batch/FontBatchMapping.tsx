import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { useFontBatchMapping } from "./hooks/use-font-batch-mapping";
import type { FontBatchMappingProps } from "./types/font-batch";

export function FontBatchMapping(props: FontBatchMappingProps) {
  const flow = useFontBatchMapping(props);
  const targets = flow.preview?.targets ?? props.plan.targets;
  return <div className="studio-form">
    <ul className="font-batch-targets" aria-label={flow.preview ? "Geplanter Schriftwechsel" : "Sammelauswahl"}>{targets.map(t => <li key={`${t.comp}:${t.layer}`}>
      <span>{t.compName} / {t.layerName}</span>
      {t.changedDocuments !== undefined && <small>{t.changedDocuments} von {t.documents} Textständen</small>}
      <Button size="sm" variant="ghost" disabled={flow.disabled} aria-label={`${t.layerName} entfernen`} onClick={() => props.remove(t)}>Entfernen</Button>
    </li>)}</ul>
    <label className="studio-field">Zielfamilie<StudioSelect aria-label="Sammel-Zielfamilie" value={flow.family} disabled={flow.disabled} onValueChange={flow.selectFamily}
      options={[{ value: "", label: "Familie wählen", disabled: true }, ...props.plan.families.map(f => ({ value: f.family, label: f.family }))]} /></label>
    <div className="font-batch-sources">{props.plan.sources.map(source => <label key={source.id} className="studio-field"><span>{source.family || "(ohne Familie)"} · {source.style || "(ohne Schnitt)"}</span>
      {!source.available && <small>Quellschnitt nicht verfügbar.</small>}
      <StudioSelect aria-label={`Sammel-Zielschnitt für ${source.family} ${source.style}`} value={flow.choices[source.id] ?? ""} disabled={flow.disabled || !flow.family} onValueChange={value => flow.selectStyle(source.id, value)}
        options={[{ value: "", label: "Zuordnung wählen", disabled: true }, { value: "keep", label: "Beibehalten" }, ...flow.styles.map(style => ({ value: `style:${style}`, label: style }))]} />
    </label>)}</div>
    <Button size="sm" variant="secondary" disabled={flow.disabled || !flow.complete} onClick={() => void flow.inspect()}>Gemeinsamen Plan prüfen</Button>
    {flow.preview && <>
      {!flow.preview.changedDocuments ? <p role="status" className="studio-note">Keine gespeicherte Schrift würde geändert.</p> : <>
        <label className="studio-confirm"><Checkbox checked={flow.confirmed} disabled={flow.disabled} onCheckedChange={value => flow.setConfirmed(value === true)} />Alle geplanten Änderungen gemeinsam übernehmen</label>
        <Button size="sm" disabled={flow.disabled || !flow.confirmed} onClick={() => void flow.apply()}>Sammelwechsel anwenden</Button>
      </>}
    </>}
    <p className="studio-note">Text, übrige Stile und Keyframes bleiben erhalten. Umbruch und Schriftmetriken können sich ändern.</p>
    {flow.pending && <p role="status" className="studio-note">Schriftplan wird geprüft oder übernommen …</p>}
    {flow.error && <p role="alert" className="studio-error">{flow.error}</p>}
  </div>;
}
