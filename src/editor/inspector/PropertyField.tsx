import { propertyAnchor } from "@/features/guide/lib/guide-anchors";
import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { BrandColorBinding } from "./brand-color/BrandColorBinding";
import { BoundBrandColor } from "./brand-color/BoundBrandColor";
import { brandExpressionMarker, isShapeColor } from "./brand-color/lib/brand-color";
import { VectorValueActions } from "./vector-values/VectorValueActions";
import { TextFontFamilyChange } from "./font-family/TextFontFamilyChange";
import { propertyTerm } from "./lib/property-labels";
import { propertyChoices } from "./lib/property-options";
import { PathInput } from "./PathInput";
import { GradientInput } from "./GradientInput";
import { TextDocumentInput } from "./TextDocumentInput";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { Check, Diamond } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { usePropertyDraft } from "./hooks/use-property-draft";
import { useEditorDraftCommit } from "../hooks/use-editor-draft-commit";
import { NumericVector } from "./NumericVector";
import { PeakPattern } from "../animation/peak/PeakPattern";
import { ComputedValue } from "./expression/ComputedValue";
import { computedNumbers } from "./expression/lib/computed-numbers";
import { PropertyExpression } from "./expression/PropertyExpression";
import { KeyframeStrip } from "../keyframes/KeyframeStrip";
import { isKeyAtPlayhead, propertyDraft } from "./lib/properties";
import { useFieldHistory } from "./hooks/use-field-history";
import type { PropertyFieldProps } from "./types/properties";

export function PropertyField({ property, context }: PropertyFieldProps) {
  const { draft, setDraft, locked, error, save, reset, resetRevision } = usePropertyDraft(property, context);
  const formRef = useEditorDraftCommit(draft !== propertyDraft(property), save);
  const { typed, stepHistory } = useFieldHistory(context.execute);
  const hasKey = isKeyAtPlayhead(property, context);
  const choices = propertyChoices(property, context.layers, draft);
  const vector = Array.isArray(property.value) && property.value.every((part): part is number => typeof part === "number") ? property.value : null;
  const complex = ["path", "text", "gradient"].includes(property.type);
  const vectorValues = property.type === "vec2" || property.type === "vec3";
  const shapeColor = isShapeColor(property);
  const brandBound = shapeColor && property.expression?.startsWith(brandExpressionMarker);
  const computed = computedNumbers(property);
  const brandScope = `${context.projectGeneration}:${context.revision}:${context.comp}:${context.layer}:${context.selectedLayerCount}:${context.time}:${property.uid}`;
  const propertyActions = <>
        <IconButton data-action="apply" {...propertyAnchor(property.path, "apply")} size="icon-xs" type="submit" icon={<Check size={13} />} title={`${property.name} übernehmen`} tooltip="Wert übernehmen" disabled={locked} />
        <IconButton data-action="key" {...propertyAnchor(property.path, "key")} term="keyframe" size="icon-xs" icon={<Diamond size={12} fill={hasKey ? "currentColor" : "none"} />} title={`${property.name} Keyframe setzen`} tooltip={hasKey ? "Keyframe aktualisieren" : "Keyframe am Abspielkopf setzen"} disabled={context.busy} onClick={() => { void save(true); }} />
        {shapeColor && property.expression === undefined && property.keys.length === 0 &&
          <BrandColorBinding key={brandScope} property={property} context={context} dirty={draft !== propertyDraft(property)} />}
        <PeakPattern property={property} context={context} dirty={draft !== propertyDraft(property)} />
  </>;
  return <div data-vector-values={vectorValues || undefined} className={`property-field${["text", "gradient", "path"].includes(property.type) ? ` property-field-${property.type}` : ""}`}>
    {computed && <ComputedValue name={property.name} term={propertyTerm(property.path, property.name)} numbers={computed} />}
    <form ref={formRef} data-editor-draft data-editor-draft-dirty={draft !== propertyDraft(property) || undefined} data-text-draft-dirty={property.type === "text" && draft !== propertyDraft(property) || undefined} onKeyDown={(event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); reset(); }
      stepHistory(event, draft === propertyDraft(property));
    }} onInput={typed} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget) && draft !== propertyDraft(property)) void save(); }} onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="property-label" {...propertyAnchor(property.path, "value")}><span><GlossaryTerm side="left" id={propertyTerm(property.path, property.name)}>{brandBound || computed ? "Grundwert" : property.name}</GlossaryTerm><small>{property.type}{property.expression ? " · Expression" : ""}</small></span>
        {vector ? <NumericVector name={property.name} value={vector} resetKey={`${context.comp}:${context.layer}:${context.time}:${resetRevision}`} busy={locked} onChange={setDraft} /> : choices ? <StudioSelect aria-label={property.name} disabled={context.busy} value={draft} onValueChange={(value) => { setDraft(value); void save(false, value); }} options={choices} /> : property.type === "text" && property.document !== undefined ? <TextDocumentInput name={property.name} draft={draft} busy={locked} onChange={setDraft} onCommit={(value) => { setDraft(value); void save(false, value); }} /> : property.type === "path" ? <PathInput name={property.name} draft={draft} busy={locked} onChange={setDraft} /> : property.type === "gradient" ? <GradientInput name={property.name} draft={draft} busy={locked} onChange={setDraft} /> : complex ? <MotionTextarea aria-label={property.name} readOnly={locked} rows={3} value={draft} onChange={(event) => setDraft(event.target.value)} spellCheck={false} />
          : <Input data-studio-control="field" type={property.type === "scalar" || property.type === "enum" ? "number" : "text"} step="any" aria-label={property.name} readOnly={locked} value={draft} onChange={(event) => setDraft(event.target.value)} spellCheck={false} />}
      </div>
      {vectorValues ? <VectorValueActions property={property} context={context} dirty={draft !== propertyDraft(property)}>{propertyActions}</VectorValueActions>
        : <div className="property-actions">{propertyActions}</div>}
    </form>
    {brandBound && <BoundBrandColor property={property} context={context} />}
    {error && <p role="alert">{error}</p>}
    {property.expression && !brandBound && <PropertyExpression property={property} expression={property.expression} context={context} />}
    {property.type === "text" && property.path === "text/sourceText" && property.document !== undefined && <TextFontFamilyChange property={property} context={context} dirty={draft !== propertyDraft(property)} />}
    <KeyframeStrip property={property} context={context} />
  </div>;
}
