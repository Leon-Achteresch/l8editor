import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { propertyTerm } from "../inspector/lib/property-labels";
import { propertyIndent } from "./lib/property-indent";
import { KeyframeMarker } from "../keyframes/KeyframeMarker";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Diamond } from "lucide-react";
import { EffectcraftIcon } from "../icons/EffectcraftIcon";
import { IconButton } from "@/components/interaction/IconButton";
import { NumericVector } from "../inspector/NumericVector";
import { useEditorDraftCommit } from "../hooks/use-editor-draft-commit";
import { usePropertyDraft } from "../inspector/hooks/use-property-draft";
import { keyCompTime } from "../inspector/lib/key-time";
import { isKeyAtPlayhead, keySelectionBatch, isKeySelected, propertyDraft } from "../inspector/lib/properties";
import type { TimelinePropertyRowProps } from "./types/row";

export function TimelinePropertyRow({ property, context, depth }: TimelinePropertyRowProps) {
  const { draft, setDraft, locked, error, save, reset, resetRevision } = usePropertyDraft(property, context);
  const formRef = useEditorDraftCommit(draft !== propertyDraft(property), save);
  const vector = Array.isArray(property.value) && property.value.every((value): value is number => typeof value === "number") ? property.value : null;
  return <div className="layer-property-row">
    <form ref={formRef} data-editor-draft className="layer-property-cell" style={{ paddingLeft: propertyIndent(depth) }} onSubmit={(event) => { event.preventDefault(); void save(); }}
      onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); reset(); return; } if (event.key === "Enter" && event.target instanceof HTMLInputElement) { event.preventDefault(); void save(); } }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget) && draft !== propertyDraft(property)) void save(); }}>
      <IconButton term="keyframe" icon={<EffectcraftIcon kind="stopwatch" size={12} />} title={`${property.name} Keyframe setzen`} tooltip="Am Abspielkopf einen Keyframe setzen" aria-pressed={property.keys.length > 0} disabled={context.busy} onClick={() => { void save(true); }} />
      <span className="layer-property-name"><GlossaryTerm id={propertyTerm(property.path, property.name)}>{property.name}</GlossaryTerm></span>
      <div className="layer-property-value">{vector ? <NumericVector name={property.name} value={vector} resetKey={`${context.comp}:${context.layer}:${context.time}:${resetRevision}`} busy={locked} onChange={setDraft} />
        : property.options?.length ? <StudioSelect aria-label={property.name} value={draft} disabled={context.busy} onValueChange={(value) => { setDraft(value); void save(false, value); }} options={property.options} />
        : property.type === "bool" ? <StudioSelect aria-label={property.name} value={draft} disabled={context.busy} onValueChange={(value) => { setDraft(value); void save(false, value); }} options={[{ value: "true", label: "An" }, { value: "false", label: "Aus" }]} />
        : <Input data-studio-control="field" aria-label={property.name} type={property.type === "scalar" ? "number" : "text"} step="any" readOnly={locked} value={draft} onChange={(event) => setDraft(event.target.value)} />}</div>
      <IconButton className="property-current-key" term="keyframe" icon={<Diamond size={10} fill={isKeyAtPlayhead(property, context) ? "currentColor" : "none"} />} title={`${property.name} Keyframe hinzufügen`} tooltip="Keyframe am aktuellen Frame hinzufügen" disabled={context.busy} onClick={() => { void save(true); }} />
      {error && <span role="alert" className="layer-property-error">{error}</span>}
    </form>
    <div className="layer-time-cell layer-property-keys" aria-label={`${property.name} Keyframes`}>
      {property.keys.map((key) => {
        const time = keyCompTime(key.time, context);
        if (time < 0 || time >= context.duration) return null;
        return <KeyframeMarker key={key.time} property={property.name} time={time} duration={context.duration} tooltip={`${key.in} / ${key.out} · Umschalt-Klick: Mehrfachauswahl`}
          selected={isKeySelected(property, context, key.time)} disabled={context.busy}
          onSelect={(toggle) => { void context.execute("engine.batch", keySelectionBatch(property, context, key.time, toggle)); }} />;
      })}
    </div>
  </div>;
}
