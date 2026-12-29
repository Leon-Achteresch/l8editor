import { useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { LOG_PARTS } from "./lib/issue-body";
import { PART_LABELS } from "./lib/report-parts";
import type { FeedbackPartProps } from "./types/feedback-form";

export function FeedbackPart({ part, onChange }: FeedbackPartProps) {
  const id = useId();
  const label = PART_LABELS[part.id];
  const log = LOG_PARTS.has(part.id);
  return <div className="feedback-part" data-log={log || undefined}>
    <Checkbox id={id} checked={part.included} onCheckedChange={(checked) => onChange({ included: checked === true })} />
    <label htmlFor={id}>{label}</label>
    <Textarea spellCheck={false} rows={log ? 2 : 1} value={part.text} disabled={!part.included} aria-label={`${label} bearbeiten`} onChange={(event) => onChange({ text: event.target.value })} />
  </div>;
}
