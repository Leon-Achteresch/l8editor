import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { flowStatus, plural } from "./lib/text-replace-view";
import type { TextReplaceFooterProps } from "./types/text-replace";

export function TextReplaceFooter({ flow }: TextReplaceFooterProps) {
  const changes=flow.plan?.changedTargets ?? null;
  const confirmable=!flow.pending && !!flow.plan && changes!==0;
  const status=flowStatus({ task: flow.task, compCount: flow.comps.length, searchTotal: flow.search?.total ?? null, selectedCount: flow.selected.length, planChanges: changes });
  return <footer className="text-replace-footer">
    <div className="text-replace-footer-status">
      {confirmable && flow.plan ? <label className="text-replace-check">
        <Checkbox checked={flow.confirmed} disabled={flow.disabled} onCheckedChange={value=>flow.setConfirmed(value===true)} />
        {plural(flow.plan.selected.length,"Ersetzung","Ersetzungen")} gemeinsam übernehmen
      </label> : <p role="status">{status}</p>}
    </div>
    <div className="text-replace-actions">
      {flow.plan && <Button size="sm" variant="ghost" disabled={flow.disabled} onClick={flow.editSelection}>Trefferwahl ändern</Button>}
      {!flow.plan ? <Button size="sm" disabled={flow.disabled || !flow.canPreview} onClick={()=>void flow.preview()}>Ersetzung prüfen</Button>
        : changes!==0 && <Button size="sm" disabled={flow.disabled || !flow.confirmed} onClick={()=>void flow.apply()}>Ersetzungen anwenden</Button>}
    </div>
  </footer>;
}
