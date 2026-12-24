import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { AiToolStep } from "./AiToolStep";
import { DECLINED, STEP_LIMIT, toolFailure } from "./lib/tool-outcome";
import type { AiToolStepsProps } from "./types/ai-tool-steps";

const OPEN_LIMIT = 3;
const TOO_MANY_STEPS = "Das waren zu viele Schritte auf einmal. Schreib „weiter“, dann macht die KI weiter.";

export function AiToolSteps({ calls, results, running }: AiToolStepsProps) {
  const steps = calls.map((call) => <AiToolStep key={call.id} call={call} result={results.get(call.id)} running={running} />);
  const list = <div className="ai-tool-steps" role="list" aria-label="Werkzeugschritte">{running ? steps.slice(-OPEN_LIMIT) : steps}</div>;
  const contents = calls.map((call) => results.get(call.id)?.content);
  const limit = contents.includes(STEP_LIMIT) && <p className="ai-chat-status">{TOO_MANY_STEPS}</p>;
  if (running || calls.length <= OPEN_LIMIT) return <>{list}{limit}</>;
  const declined = contents.filter((content) => content === DECLINED).length;
  const failed = calls.filter((call) => toolFailure(call, results.get(call.id))).length - declined;
  const title = [`${calls.length} Schritte`, failed && `${failed} fehlgeschlagen`, declined && `${declined} abgelehnt`].filter(Boolean).join(", ");
  return <>
    <MotionDisclosure className="ai-tool-steps-disclosure" title={title}>{list}</MotionDisclosure>
    {limit}
  </>;
}
