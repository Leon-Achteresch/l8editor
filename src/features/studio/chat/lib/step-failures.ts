import { commandSteps } from "@/features/ai-chat/lib/tool-labels";
import { DECLINED, toolFailure } from "@/features/ai-chat/lib/tool-outcome";
import { BROKEN_OFF } from "../../lib/studio-messages";
import type { StudioWorkStepEntry } from "../types/studio-turn-model";

export function lastingFailures(steps: StudioWorkStepEntry[]) {
  const settled = new Set<string>();
  let failures = 0;
  for (const { call, result } of [...steps].reverse()) {
    if (!result || BROKEN_OFF.has(result.content)) continue;
    const kinds = commandSteps(call.input).map((step) => step.id);
    if (!kinds.length) kinds.push(call.name);
    if (!kinds.some((kind) => settled.has(kind)) && result.content !== DECLINED && toolFailure(call, result)) failures += 1;
    for (const kind of kinds) settled.add(kind);
  }
  return failures;
}
