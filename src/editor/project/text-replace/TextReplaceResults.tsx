import { Button } from "@/components/ui/button";
import { TextReplaceEmpty } from "./TextReplaceEmpty";
import { TextReplaceHit } from "./TextReplaceHit";
import { TextReplaceSkipped } from "./TextReplaceSkipped";
import { matchKey } from "./lib/text-replace";
import { groupByComp, plural, targetName } from "./lib/text-replace-view";
import type { TextReplaceResultsProps } from "./types/text-replace";

export function TextReplaceResults({ search,selected,disabled,onToggle,onSelectAll }: TextReplaceResultsProps) {
  const chosen=new Set(selected.map(matchKey));
  const blocked=search.targets.reduce((count,target)=>count+target.hits.filter(hit=>!hit.supported).length,0);
  const eligible = search.total - blocked;
  const allSelected = chosen.size === eligible;
  return <div className="text-replace-results">
    <header className="text-replace-summary">
      <p className="text-replace-summary-title">{search.total} Treffer</p>
      <p className="text-replace-summary-meta">{plural(search.textLayers,"Textebene","Textebenen")} in {plural(search.comps.length,"Komposition","Kompositionen")} geprüft{blocked>0 && `, ${blocked} nicht wählbar`}</p>
      {eligible > 1 && <Button type="button" className="text-replace-bulk-select" size="sm" variant="secondary" disabled={disabled} onClick={() => onSelectAll(!allSelected)}>
        {allSelected ? "Auswahl aufheben" : "Alle wählbaren Treffer auswählen"}
      </Button>}
    </header>
    {search.total===0 && <TextReplaceEmpty title="Keine Treffer">In den gewählten Kompositionen kommt der Text nicht vor.</TextReplaceEmpty>}
    {groupByComp(search.comps,search.targets).map(group=><section className="text-replace-group" key={group.comp.id} aria-label={`Komposition ${group.comp.name} #${group.comp.id}`}>
      <h3 className="text-replace-group-title"><span className="text-replace-name">{group.comp.name}</span><span className="text-replace-id">#{group.comp.id}</span></h3>
      {group.items.map(target=><section className="text-replace-layer" key={`${target.comp}:${target.layer}`} aria-label={targetName(target)}>
        <h4 className="text-replace-layer-title"><span className="text-replace-name">{target.layerName}</span><span className="text-replace-id">#{target.layer}</span><span className="text-replace-layer-count">{target.hits.length} Treffer</span></h4>
        <ul className="text-replace-hits">{target.hits.map(hit=>{
          const key=matchKey({ comp: target.comp, layer: target.layer, prop: target.prop, start: hit.start, end: hit.end });
          return <TextReplaceHit key={key} target={target} hit={hit} checked={chosen.has(key)} disabled={disabled} onToggle={onToggle} />;
        })}</ul>
      </section>)}
    </section>)}
    <TextReplaceSkipped search={search} />
  </div>;
}
