import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { commandNames } from "./lib/tool-labels";
import type { AiConfirmDialogProps } from "./types/ai-confirm-dialog";

export function AiConfirmDialog({ request, onAnswer }: AiConfirmDialogProps) {
  return <AlertDialog open={request !== null} onOpenChange={(open) => { if (!open) onAnswer(false); }}>
    <AlertDialogContent className="ai-confirm">
      <AlertDialogHeader>
        <AlertDialogTitle>Werkzeug ausführen?</AlertDialogTitle>
        <AlertDialogDescription>{request?.origin === "mcp" ? "Ein MCP-Client" : "Die KI"} möchte <code>{commandNames(request?.args) ?? request?.tool}</code> ausführen. Das kann über das Projekt hinausgehen: Dateien und Angaben auf deinem Rechner lesen, Dateien schreiben oder laden, das Projekt ersetzen oder ein Skript ausführen.</AlertDialogDescription>
      </AlertDialogHeader>
      <pre className="ai-confirm-args" aria-label="Parameter">{JSON.stringify(request?.args ?? {}, null, 2)}</pre>
      <AlertDialogFooter>
        <AlertDialogCancel>Ablehnen</AlertDialogCancel>
        <AlertDialogAction onClick={(event) => { event.preventDefault(); onAnswer(true); }}>Ausführen</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
