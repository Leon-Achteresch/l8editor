import type { StudioAiTarget } from "../types/studio-ai-target";
import type { StudioData } from "../types/studio-state";
import type { StudioThread } from "../types/studio-thread";

export const HELD_BACK = "Nicht gesendet: Dieses Gespräch lief auch auf deinem Gerät. Der neue Anbieter bekommt es nur, wenn du zustimmst.";

export function asksBeforeSharing({ target, shared }: Pick<StudioData, "target" | "shared">, thread: StudioThread | null): boolean {
  if (!thread?.transcript.local || !target || target.local) return false;
  return shared[thread.id] !== target.recipient && !thread.answers.some(({ recipient }) => recipient && recipient === target.recipient);
}

export function sharingQuestion({ answers }: StudioThread, { recipient }: StudioAiTarget) {
  const talk = answers.length > 0 && answers.every((answer) => answer.recipient === null) ? "Dieses Gespräch" : "Ein Teil dieses Gesprächs";
  return `${talk} blieb bisher auf deinem Gerät. Soll jetzt alles an ${recipient ?? "den neuen Anbieter"} gehen?`;
}
