import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { useTextReplace } from "./hooks/use-text-replace";
import { useTextReplaceFocus } from "./hooks/use-text-replace-focus";
import { TextReplaceEmpty } from "./TextReplaceEmpty";
import { TextReplaceFooter } from "./TextReplaceFooter";
import { TextReplacePlanView } from "./TextReplacePlanView";
import { TextReplaceResults } from "./TextReplaceResults";
import { TextReplaceSetup } from "./TextReplaceSetup";
import type { TextReplaceFormProps } from "./types/text-replace";

const STAGE_LABEL = { idle: "Suchergebnis", results: "Suchtreffer", plan: "Ersetzungsvorschau" } as const;

export function TextReplaceForm(props: TextReplaceFormProps) {
  const flow=useTextReplace(props);
  const focus=useTextReplaceFocus(flow);
  const { reducedMotion,duration }=useMotionFeedback();
  const stage=flow.plan ? "plan" : flow.search ? "results" : "idle";
  return <div className="text-replace-form">
    <div className="text-replace-body">
      <TextReplaceSetup comps={props.comps} flow={{...flow,find:focus.find}} />
      <m.div key={stage} ref={focus.stageRef} className="text-replace-stage" role="region" tabIndex={0}
        aria-label={STAGE_LABEL[stage]} aria-busy={flow.pending} data-stage={stage}
        initial={reducedMotion ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration }}>
        {flow.error && <p ref={focus.errorRef} tabIndex={-1} className="text-replace-alert" role="alert">{flow.error}</p>}
        {flow.plan ? <TextReplacePlanView plan={flow.plan} />
          : flow.search ? <TextReplaceResults search={flow.search} selected={flow.selected} disabled={flow.disabled} onToggle={flow.toggleMatch} onSelectAll={flow.selectAllMatches} />
          : flow.task==="search" ? <TextReplaceEmpty title="Suche läuft" />
          : <TextReplaceEmpty title="Noch keine Suche">Kompositionen markieren, wörtlich suchen, Treffer wählen.</TextReplaceEmpty>}
      </m.div>
    </div>
    <TextReplaceFooter flow={{...flow,preview:focus.preview}} />
  </div>;
}
