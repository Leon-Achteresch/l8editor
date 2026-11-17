import { useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { MAX_TEXT_REPLACE_COMPS } from "./lib/text-replace";
import type { TextReplaceCompPickerProps } from "./types/text-replace";

export function TextReplaceCompPicker({ comps,selected,disabled,onToggle }: TextReplaceCompPickerProps) {
  const id=useId(); const full=selected.length>=MAX_TEXT_REPLACE_COMPS;
  return <fieldset className="text-replace-comps">
    <legend><span>Kompositionen</span><span className="text-replace-count" aria-hidden="true">{selected.length}/{MAX_TEXT_REPLACE_COMPS}</span><span className="sr-only">{selected.length} von höchstens {MAX_TEXT_REPLACE_COMPS} gewählt</span></legend>
    <ul>{comps.map(comp=>{
      const checked=selected.includes(comp.id);
      return <li key={comp.id}><label className="text-replace-comp-row" data-checked={checked || undefined}>
        <Checkbox aria-label={comp.name} aria-describedby={`${id}-${comp.id}`} checked={checked} disabled={disabled || (!checked && full)} onCheckedChange={()=>onToggle(comp.id)} />
        <span className="text-replace-name">{comp.name}</span>
        <span className="text-replace-id" id={`${id}-${comp.id}`}>#{comp.id}</span>
      </label></li>;
    })}</ul>
  </fieldset>;
}
