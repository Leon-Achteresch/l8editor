import { useEffect, useRef } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { commandNames } from "./lib/tool-labels";
import type { AiConfirmDialogProps } from "./types/ai-confirm-dialog";

export function AiConfirmDialog({ request, locked, onAnswer }: AiConfirmDialogProps) {
  const decline = useRef<HTMLButtonElement>(null);
  const id = request?.id;
  useEffect(() => { if (id && locked) decline.current?.focus(); }, [id, locked]);

  return <AlertDialog open={request !== null} onOpenChange={(open) => { if (!open) onAnswer(false); }}>
    <AlertDialogContent className="ai-confirm">
      <AlertDialogHeader>
        <AlertDialogTitle>Werkzeug ausführen?</AlertDialogTitle>
        <AlertDialogDescription>{request?.origin === "mcp" ? "Ein MCP-Client" : "Die KI"} möchte <code>{commandNames(request?.args) ?? request?.tool}</code> ausführen. Das kann über das Projekt hinausgehen: Dateien und Angaben auf deinem Rechner lesen, Dateien schreiben oder laden, das Projekt ersetzen oder ein Skript ausführen.</AlertDialogDescription>
      </AlertDialogHeader>
      <pre className="ai-confirm-args" aria-label="Parameter">{JSON.stringify(request?.args ?? {}, null, 2)}</pre>
      <AlertDialogFooter>
        <AlertDialogCancel ref={decline}>Ablehnen</AlertDialogCancel>
        <AlertDialogAction disabled={locked} onClick={(event) => { event.preventDefault(); onAnswer(true); }}>Ausführen</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
