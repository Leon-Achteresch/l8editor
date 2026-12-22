import { Check, CircleDashed, X } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { toolDetail, toolLabel } from "./lib/tool-labels";
import type { AiToolStepProps } from "./types/ai-tool-step";

export function AiToolStep({ call, result, running = false }: AiToolStepProps) {
  const status = result ? result.is_error ? "error" : "done" : running ? "running" : "open";
  const detail = toolDetail(call.input);
  return <div className="ai-tool-step" data-status={status} role="listitem">
    {status === "done" && <Check size={12} aria-label="Ausgeführt" />}
    {status === "error" && <X size={12} aria-label="Fehlgeschlagen" />}
    {status === "open" && <CircleDashed size={12} aria-label="Offen" />}
    {status === "running" && <Spinner aria-label="Läuft" />}
    <span className="ai-tool-step-name">{toolLabel(call.name)}</span>
    {detail && <code className="ai-tool-step-detail" title={detail}>{detail}</code>}
    {result?.is_error && <p className="ai-tool-step-error">{result.content}</p>}
    {result?.image && <img className="ai-tool-step-preview" src={`data:image/png;base64,${result.image}`} alt="Vorschau des Projekts" />}
  </div>;
}
