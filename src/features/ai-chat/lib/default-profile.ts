import { loadCliStatus } from "./ai-profiles";
import type { AiProfile, AiProfileId } from "../types/ai-profile";

const CLI_ORDER = ["codex", "claude"] as const;

export async function findDefaultProfile(profiles: AiProfile[]): Promise<AiProfileId> {
  if (profiles.some((profile) => profile.id === "anthropic" && profile.ready)) return "anthropic";
  const ready = await Promise.all(CLI_ORDER.map((profile) => loadCliStatus(profile).then((status) => status.ready, () => false)));
  return CLI_ORDER.find((_, index) => ready[index]) ?? CLI_ORDER[0];
}
