import { Checkbox } from "@/components/ui/checkbox";
import { matchKey } from "./lib/text-replace";
import type { TextReplaceResultsProps } from "./types/text-replace";

export function TextReplaceResults({ search,selected,disabled,onToggle }: TextReplaceResultsProps) {
  return <div className="text-replace-results" tabIndex={0} role="region" aria-label="Suchtreffer">
    <p role="status">{search.total} Treffer · {search.textLayers} Textebenen in {search.comps.length} Kompositionen geprüft.</p>
    {search.targets.map(t=><section key={`${t.comp}:${t.layer}`} aria-label={`${t.compName} / ${t.layerName}`}>
      <strong>{t.compName} / {t.layerName}</strong>
      <pre className="text-replace-context">{t.before.text}</pre>
      {t.hits.map(h=>{
        const match={comp:t.comp,layer:t.layer,prop:t.prop,start:h.start,end:h.end};
        return <label key={h.start} className="text-replace-check"><Checkbox disabled={disabled || !h.supported} checked={selected.some(m=>matchKey(m)===matchKey(match))} onCheckedChange={()=>onToggle(match)} />
          <span>Zeichen {h.start+1}–{h.end}<small>{h.style ? `${h.style.font} · ${h.style.style}` : h.reason}</small></span>
        </label>;
      })}
    </section>)}
    {search.unsupported.length>0 && <details><summary>{search.unsupported.length} Textebenen ausgelassen</summary><ul>{search.unsupported.map(t=><li key={`${t.comp}:${t.layer}`}>{t.compName} / {t.layerName}: {t.reason}</li>)}</ul></details>}
  </div>;
}
