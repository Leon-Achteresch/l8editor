import { Check, Trash2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { useExpressionDraft } from "./hooks/use-expression-draft";
import { expressionErrorText } from "./lib/expression-error";
import type { PropertyExpressionProps } from "./types/expression";
import "./property-expression.css";

export function PropertyExpression(props: PropertyExpressionProps) {
  const { property, context } = props;
  const { formRef, draft, setDraft, error, dirty, save, reset } = useExpressionDraft(props);
  return <form ref={formRef} data-editor-draft data-editor-draft-dirty={dirty || undefined} className="property-expression" onSubmit={(event) => { event.preventDefault(); void save(draft); }}>
    <MotionTextarea aria-label={`${property.name} Expression`} rows={Math.min(8, draft.split("\n").length + 1)} value={draft} spellCheck={false} readOnly={context.busy} aria-invalid={error !== null} onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        const submit = event.key === "Enter" && (event.ctrlKey || event.metaKey);
        if (event.key !== "Escape" && !submit) return;
        event.preventDefault();
        event.stopPropagation();
        if (submit) void save(draft);
        else reset();
      }} />
    <div className="property-actions">
      <IconButton type="submit" size="icon-xs" icon={<Check size={13} />} title="Expression übernehmen" tooltip="Strg+Enter" disabled={context.busy || !dirty} />
      <IconButton size="icon-xs" icon={<Trash2 size={13} />} title="Expression entfernen" tooltip="Keyframes und Wert bleiben erhalten" disabled={context.busy} onClick={() => { void save(""); }} />
    </div>
    {error && <p role="alert" title={error}>{expressionErrorText(error)}</p>}
  </form>;
}
