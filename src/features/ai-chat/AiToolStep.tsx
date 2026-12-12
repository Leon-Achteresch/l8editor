import { Check, CircleDashed, X } from "lucide-react";
import type { AiToolStepProps } from "./types/ai-tool-step";

function subject(input: unknown) {
  if (!input || typeof input !== "object") return null;
  const value = "id" in input ? input.id : "effect" in input ? input.effect : "path" in input ? input.path : null;
  return typeof value === "string" ? value : null;
}

export function AiToolStep({ call, result }: AiToolStepProps) {
  const status = !result ? "open" : result.is_error ? "error" : "done";
  const Icon = status === "done" ? Check : status === "error" ? X : CircleDashed;
  const detail = subject(call.input);
  return <div className="ai-tool-step" data-status={status} role="listitem">
    <Icon size={12} aria-label={status === "done" ? "Ausgeführt" : status === "error" ? "Fehlgeschlagen" : "Offen"} />
    <code>{call.name}</code>
    {detail && <span className="ai-tool-step-detail">{detail}</span>}
    {result?.is_error && <p className="ai-tool-step-error">{result.content}</p>}
    {result?.image && <img className="ai-tool-step-preview" src={`data:image/png;base64,${result.image}`} alt={`Vorschau von ${call.name}`} />}
  </div>;
}
