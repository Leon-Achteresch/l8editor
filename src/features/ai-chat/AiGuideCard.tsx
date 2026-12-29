import { Check, Footprints, SkipForward } from "lucide-react";
import { useEffect, useEffectEvent, useRef } from "react";
import { Button } from "@/components/ui/button";
import { parseGuide } from "@/features/guide/lib/guide-schema";
import { useGuideStore } from "@/features/guide/lib/guide-store";
import type { AiCardProps } from "./types/ai-card";

export function AiGuideCard({ call, result, busy, arriving }: AiCardProps) {
  const run = useGuideStore((state) => state.run?.id === call.id ? state.run : null);
  const outcome = useGuideStore((state) => state.outcomes[call.id]);
  const start = useGuideStore((state) => state.start);
  const guide = parseGuide(call.input);
  const fresh = useRef(false);
  const begin = useEffectEvent(() => { if (guide) { window.location.hash = "/"; start(guide, call.id); } });
  useEffect(() => {
    if (arriving) fresh.current = true;
    if (arriving || busy || !fresh.current) return;
    fresh.current = false;
    if (!result) begin();
  }, [arriving, busy, result]);
  if (result?.is_error) return null;
  if (!guide) return <p className="ai-chat-status">Die Führung ist unvollständig. Frag bitte noch einmal.</p>;
  const running = run?.status === "running";
  const current = running ? run.index : -1;
  const shown = Boolean(outcome ?? result);
  return <article className="ai-guide-card" data-status={running ? "running" : shown ? "ended" : "ready"} aria-label={`Führung: ${guide.title}`}>
    <header><Footprints size={13} aria-hidden="true" /><h3>{guide.title}</h3></header>
    <ol>
      {guide.steps.map((step, index) => {
        const mark = run?.marks[index] ?? "open";
        return <li key={`${index}:${step.anchor}`} data-mark={mark} aria-current={index === current ? "step" : undefined}>
          <span className="ai-guide-mark" aria-hidden="true">{mark === "skipped" ? <SkipForward size={11} /> : mark === "open" ? index + 1 : <Check size={11} />}</span>
          <span>{step.text}{mark !== "open" && <span className="sr-only">{mark === "skipped" ? " (übersprungen)" : " (erledigt)"}</span>}</span>
        </li>;
      })}
    </ol>
    {!running && <footer>
      <Button size="sm" variant={shown ? "secondary" : "default"} disabled={busy && !shown} onClick={begin}>{shown ? "Noch einmal zeigen" : "Los geht’s"}</Button>
    </footer>}
  </article>;
}
