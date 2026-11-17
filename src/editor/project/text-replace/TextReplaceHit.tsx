import { useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { charRange, hitSnippet, styleLabel } from "./lib/text-replace-view";
import type { TextReplaceHitProps } from "./types/text-replace";

export function TextReplaceHit({ target,hit,checked,disabled,onToggle }: TextReplaceHitProps) {
  const id=useId(); const snippet=hitSnippet(target.before.text,hit); const range=charRange(hit);
  const state=!hit.supported ? "blocked" : checked ? "selected" : "open";
  return <li className="text-replace-hit" data-state={state}>
    <label>
      <Checkbox aria-label={`Zeichen ${range}`} aria-describedby={`${id}-context ${id}-meta`} checked={checked} disabled={disabled || !hit.supported}
        onCheckedChange={()=>onToggle({ comp: target.comp, layer: target.layer, prop: target.prop, start: hit.start, end: hit.end })} />
      <span className="text-replace-snippet" id={`${id}-context`}>
        {snippet.clippedStart && <span className="text-replace-clip">…</span>}{snippet.before}<mark>{snippet.hit}</mark>{snippet.after}{snippet.clippedEnd && <span className="text-replace-clip">…</span>}
      </span>
      <span className="text-replace-hit-meta" id={`${id}-meta`}>
        <span>Zeichen {range}</span>
        <span className="text-replace-style">{styleLabel(hit.style)}</span>
      </span>
    </label>
    {!hit.supported && <p className="text-replace-blocked">Nicht wählbar: {hit.reason}</p>}
  </li>;
}
