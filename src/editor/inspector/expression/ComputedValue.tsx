import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { computedText } from "./lib/computed-text";
import type { ComputedValueProps } from "./types/expression";
import "./property-expression.css";

export function ComputedValue({ name, term, numbers }: ComputedValueProps) {
  return <div className="computed-value">
    <GlossaryTerm side="left" id={term}>{name}</GlossaryTerm>
    <output aria-live="off" className="computed-number" aria-label={`${name} berechnet`}>{computedText(numbers)}</output>
    <small>berechnet</small>
  </div>;
}
