import { loadProfiles, runsLocally } from "@/features/ai-chat/lib/ai-profiles";
import type { StudioAiTarget } from "../types/studio-ai-target";
import { StudioFailure } from "./studio-problems";

const CHANGED = "Nicht gesendet: Der Anbieter wurde inzwischen geändert.";
const UNKNOWN = "Nicht gesendet: Der Anbieter ließ sich nicht prüfen.";

export function sameTarget(left: StudioAiTarget | null, right: StudioAiTarget | null) {
  if (left === null || right === null) return left === right;
  return left.profile === right.profile && left.model === right.model && left.address === right.address && left.local === right.local && left.recipient?.key === right.recipient?.key;
}

export async function confirmProvider({ profile, model, address, local }: StudioAiTarget): Promise<void> {
  const profiles = await loadProfiles().catch(() => { throw new StudioFailure("provider", null, UNKNOWN); });
  const current = profiles.find((known) => known.id === profile);
  if (current?.baseUrl !== address || runsLocally(current, model) !== local) throw new StudioFailure("provider", null, CHANGED);
}
