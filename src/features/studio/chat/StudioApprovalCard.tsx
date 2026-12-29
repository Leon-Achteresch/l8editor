import { ShieldQuestion } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { Button } from "@/components/ui/button";
import { confirmDetails } from "@/features/ai-chat/lib/confirm-details";
import { confirmSteps } from "@/features/ai-chat/lib/tool-labels";
import type { StudioApprovalCardProps } from "./types/studio-chat-props";

const UNLOCK_MS = 600;

function focusIsFree() {
  const focused = document.activeElement;
  return focused === null || focused === document.body || (focused instanceof HTMLTextAreaElement && focused.closest(".studio-composer") !== null && !focused.value);
}

export function StudioApprovalCard({ approval, onAnswer }: StudioApprovalCardProps) {
  const id = useId();
  const card = useRef<HTMLElement>(null);
  const [locked, setLocked] = useState(true);
  const { tool, args } = approval.request;
  const steps = confirmSteps(tool, args);
  const { effects, paths, unclear } = confirmDetails(tool, args);
  const total = steps.reduce((sum, step) => sum + step.count, 0);
  useEffect(() => {
    if (focusIsFree()) card.current?.focus();
    const timer = setTimeout(() => setLocked(false), UNLOCK_MS);
    return () => clearTimeout(timer);
  }, []);
  const answer = (approve: boolean) => {
    if (approve && locked) return;
    onAnswer(approve);
    document.querySelector<HTMLElement>(".studio-composer textarea")?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); answer(false); }
    if (event.key === "Enter" && event.target === event.currentTarget) { event.preventDefault(); answer(true); }
  };
  return <section ref={card} className="studio-approval" role="alertdialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} tabIndex={-1} onKeyDown={onKeyDown}>
    <header id={`${id}-title`}><ShieldQuestion size={14} aria-hidden="true" />{total > 1 ? `${total} Schritte erlauben?` : "Schritt erlauben?"}</header>
    <div id={`${id}-text`} className="studio-approval-text">
      <ul>{steps.map((step) => <li key={step.id}>{step.count > 1 && <span>{step.count} ×</span>}<strong>{step.label}</strong></li>)}</ul>
      {effects.map((effect) => <p key={effect}>{effect}</p>)}
      {paths.length > 0 && <ul className="studio-approval-paths" aria-label="Dateien und Ordner">{paths.map((path) => <li key={path}>{path}</li>)}</ul>}
    </div>
    <MotionDisclosure title="Genaue Angaben" defaultOpen={unclear}><pre>{JSON.stringify(args ?? {}, null, 2)}</pre></MotionDisclosure>
    <footer>
      <Button size="sm" variant="ghost" onClick={() => answer(false)}>Ablehnen<kbd aria-hidden="true">Esc</kbd></Button>
      <Button size="sm" aria-disabled={locked || undefined} onClick={() => answer(true)}>Erlauben<kbd aria-hidden="true">Enter</kbd></Button>
    </footer>
  </section>;
}
