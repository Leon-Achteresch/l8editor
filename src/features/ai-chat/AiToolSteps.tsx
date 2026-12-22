import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { AiToolStep } from "./AiToolStep";
import type { AiToolStepsProps } from "./types/ai-tool-steps";

const OPEN_LIMIT = 3;

export function AiToolSteps({ calls, results, running }: AiToolStepsProps) {
  const steps = calls.map((call) => <AiToolStep key={call.id} call={call} result={results.get(call.id)} running={running} />);
  const list = <div className="ai-tool-steps" role="list" aria-label="Werkzeugschritte">{running ? steps.slice(-OPEN_LIMIT) : steps}</div>;
  if (running || calls.length <= OPEN_LIMIT) return list;
  const failed = calls.filter((call) => results.get(call.id)?.is_error).length;
  return <MotionDisclosure className="ai-tool-steps-disclosure" title={`${calls.length} Schritte${failed ? `, ${failed} fehlgeschlagen` : ""}`}>{list}</MotionDisclosure>;
}
