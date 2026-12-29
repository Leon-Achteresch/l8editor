import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { propertyTerm } from "../inspector/lib/property-labels";
import { propertyIndent } from "./lib/property-indent";
import { selectedKeyRows } from "../keyframes/lib/keyframe-drag";
import { KeyframeMarker } from "../keyframes/KeyframeMarker";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Diamond } from "lucide-react";
import { EffectcraftIcon } from "../icons/EffectcraftIcon";
import { IconButton } from "@/components/interaction/IconButton";
import { NumericVector } from "../inspector/NumericVector";
import { useEditorDraftCommit } from "../hooks/use-editor-draft-commit";
import { computedNumbers } from "../inspector/expression/lib/computed-numbers";
import { computedText } from "../inspector/expression/lib/computed-text";
import { addExpression } from "../inspector/expression/lib/expression-command";
import { usePropertyDraft } from "../inspector/hooks/use-property-draft";
import { propertyChoices } from "../inspector/lib/property-options";
import { keyCompTime } from "../inspector/lib/key-time";
import { isKeyAtPlayhead, keyClickParams, isKeySelected, propertyDraft } from "../inspector/lib/properties";
import type { TimelinePropertyRowProps } from "./types/row";

export function TimelinePropertyRow({ property, context, depth }: TimelinePropertyRowProps) {
  const { draft, setDraft, locked, error, save, reset, resetRevision } = usePropertyDraft(property, context);
  const formRef = useEditorDraftCommit(draft !== propertyDraft(property), save);
  const choices = propertyChoices(property, context.layers, draft);
  const vector = Array.isArray(property.value) && property.value.every((value): value is number => typeof value === "number") ? property.value : null;
  const computed = computedNumbers(property);
  return <div className="layer-property-row">
    <form ref={formRef} data-editor-draft className="layer-property-cell" style={{ paddingLeft: propertyIndent(depth) }} onSubmit={(event) => { event.preventDefault(); void save(); }}
      onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); reset(); return; } if (event.key === "Enter" && event.target instanceof HTMLInputElement) { event.preventDefault(); void save(); } }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget) && draft !== propertyDraft(property)) void save(); }}>
      <IconButton term="keyframe" icon={<EffectcraftIcon kind="stopwatch" size={12} />} title={`${property.name} Keyframe setzen`} tooltip="Klick: Keyframe setzen · Alt+Klick: Expression hinzufügen" aria-pressed={property.keys.length > 0} disabled={context.busy} onClick={(event) => { void (event.altKey ? addExpression(property, context) : save(true)); }} />
      <span className="layer-property-name"><GlossaryTerm id={propertyTerm(property.path, property.name)}>{property.name}</GlossaryTerm>{property.expression && <small> · Expression</small>}</span>
      <div className="layer-property-value">{computed ? <output aria-live="off" className="computed-number" aria-label={`${property.name} berechnet`} title="Berechnet. Der Grundwert steht in den Eigenschaften.">{computedText(computed)}</output>
        : vector ? <NumericVector name={property.name} value={vector} resetKey={`${context.comp}:${context.layer}:${context.time}:${resetRevision}`} busy={locked} onChange={setDraft} />
        : choices ? <StudioSelect aria-label={property.name} disabled={context.busy} value={draft} onValueChange={(value) => { setDraft(value); void save(false, value); }} options={choices} />
        : <Input data-studio-control="field" aria-label={property.name} type={property.type === "scalar" ? "number" : "text"} step="any" readOnly={locked} value={draft} onChange={(event) => setDraft(event.target.value)} />}</div>
      <IconButton className="property-current-key" term="keyframe" icon={<Diamond size={10} fill={isKeyAtPlayhead(property, context) ? "currentColor" : "none"} />} title={`${property.name} Keyframe hinzufügen`} tooltip="Keyframe am aktuellen Frame hinzufügen" disabled={context.busy} onClick={() => { void save(true); }} />
      {error && <span role="alert" className="layer-property-error">{error}</span>}
    </form>
    <div className="layer-time-cell layer-property-keys" aria-label={`${property.name} Keyframes`}>
      {property.keys.map((key) => {
        const time = keyCompTime(key.time, context);
        if (time < 0 || time >= context.duration) return null;
        return <KeyframeMarker key={key.time} property={property.name} time={time} duration={context.duration} incoming={key.in} outgoing={key.out} tooltip={`${key.in} / ${key.out} · Doppelklick: hinspringen · Ziehen: verschieben · Alt+Ziehen: Abstand ändern · Umschalt-Klick: Mehrfachauswahl`}
          selected={isKeySelected(property, context, key.time)} disabled={context.busy}
          drag={{ comp: context.comp, layer: context.layer, prop: property.uid, keyTime: key.time, time, duration: context.duration, frameRate: context.frameRate, selected: isKeySelected(property, context, key.time), selection: () => selectedKeyRows(context), disabled: context.busy, execute: context.execute }}
          onSelect={(toggle) => { void context.execute("keys.select", keyClickParams(property, context, key.time, toggle)); }}
          onJump={() => { void context.execute("time.set", { comp: context.comp, time }); }} />;
      })}
    </div>
  </div>;
}
