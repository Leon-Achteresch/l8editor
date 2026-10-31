import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { MotionSelect } from "@/components/interaction/MotionSelect";
import { MotionInput } from "@/components/interaction/MotionInput";
import { MotionButton } from "@/components/interaction/MotionButton";
import { usePropertyDraft } from "./hooks/use-property-draft";
import { NumericVector } from "./numeric-vector";
import { KeyframeStrip } from "./keyframe-strip";
import { isKeyAtPlayhead } from "./lib/properties";
import type { PropertyFieldProps } from "./types/properties";

export function PropertyField({ property, context }: PropertyFieldProps) {
  const { draft, setDraft, error, save } = usePropertyDraft(property, context);
  const hasKey = isKeyAtPlayhead(property, context);
  const vector = Array.isArray(property.value) && property.value.every((part): part is number => typeof part === "number") ? property.value : null;
  const complex = ["path", "text", "gradient"].includes(property.type);
  return <div className="property-field">
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="property-label"><span>{property.name}<small>{property.type}{property.expression ? " · Expression" : ""}</small></span>
        {vector ? <NumericVector name={property.name} value={vector} busy={context.busy} onChange={setDraft} /> : property.options?.length ? <MotionSelect aria-label={property.name} disabled={context.busy} value={draft} onChange={(event) => setDraft(event.target.value)}>
          {property.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </MotionSelect> : property.type === "bool" ? <MotionSelect aria-label={property.name} disabled={context.busy} value={draft} onChange={(event) => setDraft(event.target.value)}>
          <option value="true">An</option><option value="false">Aus</option>
        </MotionSelect> : complex ? <MotionTextarea aria-label={property.name} disabled={context.busy} rows={3} value={draft} onChange={(event) => setDraft(event.target.value)} spellCheck={false} />
          : <MotionInput type={property.type === "scalar" || property.type === "enum" ? "number" : "text"} step="any" aria-label={property.name} disabled={context.busy} value={draft} onChange={(event) => setDraft(event.target.value)} spellCheck={false} />}
      </div>
      <div className="property-actions">
        <MotionButton type="submit" disabled={context.busy}>Übernehmen</MotionButton>
        <MotionButton type="button" disabled={context.busy} aria-label={`${property.name} Keyframe setzen`} onClick={() => { void save(true); }}>{hasKey ? "◆ Aktualisieren" : "◇ Keyframe"}</MotionButton>
      </div>
    </form>
    {error && <p role="alert">{error}</p>}
    {property.expression && <p className="muted">Expression: <code>{property.expression}</code></p>}
    <KeyframeStrip property={property} context={context} />
  </div>;
}
