import { useId } from "react";
import { Textarea } from "@/components/ui/textarea";
import type { FeedbackFieldProps } from "./types/feedback-form";

export function FeedbackField({ label, value, placeholder, rows = 2, invalid = false, onChange }: FeedbackFieldProps) {
  const id = useId();
  return <div className="feedback-field">
    <label htmlFor={id}>{label}</label>
    <Textarea id={id} rows={rows} value={value} placeholder={placeholder} aria-invalid={invalid || undefined} onChange={(event) => onChange(event.target.value)} />
  </div>;
}
