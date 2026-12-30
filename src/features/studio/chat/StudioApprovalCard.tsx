import { ShieldQuestion } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { Button } from "@/components/ui/button";
import { confirmDetails } from "@/features/ai-chat/lib/confirm-details";
import { confirmSteps } from "@/features/ai-chat/lib/tool-labels";
import { useStudioStore } from "../lib/studio-store";
import { focusComposer } from "./lib/focus-composer";
import { focusIsLost } from "./lib/focus-is-lost";
import { netQuestion } from "./lib/net-question";
import type { StudioApprovalCardProps } from "./types/studio-chat-props";

const UNLOCK_MS = 600;

export function StudioApprovalCard({ approval, onAnswer }: StudioApprovalCardProps) {
  const id = useId();
  const decline = useRef<HTMLButtonElement>(null);
  const [locked, setLocked] = useState(true);
  const { tool, args } = approval.request;
  const child = useStudioStore((state) => state.threads[approval.thread]?.parent ? state.threads[approval.thread].title : null);
  const question = netQuestion(tool, args);
  const steps = confirmSteps(tool, args);
  const { effects, paths, unclear } = confirmDetails(tool, args);
  const total = steps.reduce((sum, step) => sum + step.count, 0);
  useEffect(() => {
    if (focusIsLost()) decline.current?.focus();
    const timer = setTimeout(() => setLocked(false), UNLOCK_MS);
    return () => clearTimeout(timer);
  }, []);
  const answer = (approve: boolean) => {
    if (approve && locked) return;
    onAnswer(approve);
    focusComposer();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    answer(false);
  };
  return <section className="studio-approval" role="group" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} onKeyDown={onKeyDown}>
    <header id={`${id}-title`}><ShieldQuestion size={14} aria-hidden="true" />{question ? question.title : total > 1 ? `${total} Schritte erlauben?` : "Schritt erlauben?"}{child && <small>Subagent „{child}“</small>}</header>
    <div id={`${id}-text`} className="studio-approval-text">
      {question ? <><p>{question.text}</p><p>Dein Ja gilt ab jetzt. Unter Einstellungen → Datenschutz nimmst du es zurück.</p></> : <ul>{steps.map((step) => <li key={step.id}>{step.count > 1 && <span>{step.count} ×</span>}<strong>{step.label}</strong></li>)}</ul>}
      {!question && effects.map((effect) => <p key={effect}>{effect}</p>)}
      {paths.length > 0 && <ul className="studio-approval-paths" aria-label="Dateien und Ordner">{paths.map((path) => <li key={path}>{path}</li>)}</ul>}
    </div>
    {!question && <MotionDisclosure title="Genaue Angaben" defaultOpen={unclear}><pre>{JSON.stringify(args ?? {}, null, 2)}</pre></MotionDisclosure>}
    <footer>
      <Button ref={decline} size="sm" variant="ghost" onClick={() => answer(false)}>Ablehnen<kbd aria-hidden="true">Esc</kbd></Button>
      <Button size="sm" aria-disabled={locked || undefined} onClick={() => answer(true)}>Erlauben</Button>
    </footer>
  </section>;
}
