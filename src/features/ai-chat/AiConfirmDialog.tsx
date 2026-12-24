import { useEffect, useRef } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { confirmDetails } from "./lib/confirm-details";
import { confirmSteps } from "./lib/tool-labels";
import type { AiConfirmDialogProps } from "./types/ai-confirm-dialog";

export function AiConfirmDialog({ request, locked, onAnswer }: AiConfirmDialogProps) {
  const decline = useRef<HTMLButtonElement>(null);
  const id = request?.id;
  const steps = request ? confirmSteps(request.tool, request.args) : [];
  const { effects, paths, unclear } = confirmDetails(request?.tool ?? "", request?.args);
  const total = steps.reduce((sum, step) => sum + step.count, 0);
  useEffect(() => { if (id && locked) decline.current?.focus(); }, [id, locked]);

  return <AlertDialog open={request !== null} onOpenChange={(open) => { if (!open) onAnswer(false); }}>
    <AlertDialogContent className="ai-confirm">
      <AlertDialogHeader>
        <AlertDialogTitle>{total > 1 ? `${total} Schritte ausführen?` : "Schritt ausführen?"}</AlertDialogTitle>
        <AlertDialogDescription asChild><div>
          <p>{request?.origin === "mcp" ? "Ein anderes Programm (MCP)" : "Die KI"} möchte ausführen:</p>
          <ul className="ai-confirm-steps">{steps.map((step) => <li key={step.id}>
            {total > 1 && <span>{step.count} ×</span>} <strong>{step.label}</strong>
          </li>)}</ul>
          {effects.map((effect) => <p key={effect}>{effect}</p>)}
          <p>Antwortest du nicht innerhalb einer Minute, passiert nichts.</p>
          {paths.length > 0 && <ul className="ai-confirm-paths" aria-label="Dateien und Ordner">{paths.map((path) => <li key={path}>{path}</li>)}</ul>}
        </div></AlertDialogDescription>
      </AlertDialogHeader>
      <MotionDisclosure key={id} title="Genaue Angaben" defaultOpen={unclear}><pre className="ai-confirm-args" aria-label="Parameter">{JSON.stringify(request?.args ?? {}, null, 2)}</pre></MotionDisclosure>
      <AlertDialogFooter>
        <AlertDialogCancel ref={decline}>Ablehnen</AlertDialogCancel>
        <AlertDialogAction disabled={locked} onClick={(event) => { event.preventDefault(); onAnswer(true); }}>Ausführen</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
