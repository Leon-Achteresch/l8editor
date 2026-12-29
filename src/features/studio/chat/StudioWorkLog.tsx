import { useState } from "react";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { Button } from "@/components/ui/button";
import { AiMarkdown } from "@/features/ai-chat/AiMarkdown";
import { DECLINED, toolFailure } from "@/features/ai-chat/lib/tool-outcome";
import { formatDuration } from "./lib/format-duration";
import { StudioWorkStep } from "./StudioWorkStep";
import type { StudioWorkLogProps } from "./types/studio-chat-props";
import type { StudioWorkEntry } from "./types/studio-turn-model";

const SHOWN_WHILE_RUNNING = 4;

function heading(entries: StudioWorkEntry[], duration: number | null) {
  const steps = entries.filter((entry) => entry.kind === "step");
  const declined = steps.filter(({ result }) => result?.content === DECLINED).length;
  const failed = steps.filter(({ call, result }) => toolFailure(call, result)).length - declined;
  return [
    steps.length === 1 ? "1 Schritt" : `${steps.length} Schritte`, duration !== null && formatDuration(duration),
    failed > 0 && `${failed} nicht geklappt`, declined > 0 && `${declined} abgelehnt`,
  ].filter(Boolean).join(" · ");
}

export function StudioWorkLog({ entries: known, running, duration }: StudioWorkLogProps) {
  const [all, setAll] = useState(false);
  const entries = running ? known.filter((entry) => entry.kind === "say" || entry.result) : known;
  const hidden = running && !all ? Math.max(0, entries.length - SHOWN_WHILE_RUNNING) : 0;
  const list = <ul className="studio-steps" aria-label="Arbeitsschritte">
    {entries.slice(hidden).map((entry) => entry.kind === "step"
      ? <StudioWorkStep key={entry.key} entry={entry} running={running} />
      : <li key={entry.key} className="studio-step-say"><AiMarkdown text={entry.text} /></li>)}
  </ul>;
  if (!entries.length) return null;
  if (!running) return <MotionDisclosure className="studio-work" lazy title={heading(entries, duration)}>{list}</MotionDisclosure>;
  return <div className="studio-work">
    {hidden > 0 && <Button variant="ghost" size="xs" className="studio-work-more" onClick={() => setAll(true)}>{hidden === 1 ? "1 früherer Schritt" : `${hidden} frühere Schritte`}</Button>}
    {list}
  </div>;
}
