import { ArrowRight } from "lucide-react";
import { TextReplaceChange } from "./TextReplaceChange";
import { groupByComp, plural, sameTarget } from "./lib/text-replace-view";
import type { TextReplacePlanProps } from "./types/text-replace";

export function TextReplacePlanView({ plan }: TextReplacePlanProps) {
  const { search }=plan;
  return <div className="text-replace-plan">
    <header className="text-replace-summary">
      <p className="text-replace-swap">
        <del>{search.needle}</del><ArrowRight aria-hidden="true" />{plan.replacement ? <><span className="sr-only">ersetzen durch</span><ins>{plan.replacement}</ins></> : <span className="text-replace-delete">löschen</span>}
      </p>
      <p className="text-replace-summary-meta">{plan.selected.length} von {search.total} Treffern, {plural(plan.changedTargets,"Textebene ändert","Textebenen ändern")} sich{search.unsupported.length>0 && `, ${plural(search.unsupported.length,"Textebene","Textebenen")} ausgelassen`}</p>
    </header>
    {groupByComp(search.comps,plan.changes).map(group=><section className="text-replace-group" key={group.comp.id} aria-label={`Komposition ${group.comp.name} #${group.comp.id}`}>
      <h3 className="text-replace-group-title"><span className="text-replace-name">{group.comp.name}</span><span className="text-replace-id">#{group.comp.id}</span></h3>
      {group.items.map(change=>{
        const target=search.targets.find(item=>sameTarget(item,change));
        if (!target) return null;
        return <TextReplaceChange key={`${change.comp}:${change.layer}`} change={change} target={target} matches={plan.selected.filter(match=>sameTarget(match,change))} replacement={plan.replacement} />;
      })}
    </section>)}
  </div>;
}
