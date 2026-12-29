import { runsLocally } from "@/features/ai-chat/lib/ai-profiles";
import type { AiProfile } from "@/features/ai-chat/types/ai-profile";
import type { DataRecipient } from "../types/data-recipient";

const PROVIDERS: Partial<Record<AiProfile["id"], string>> = {
  codex: "OpenAI (ChatGPT)",
  claude: "Anthropic (Claude)",
  anthropic: "Anthropic (Claude)",
};

export function dataRecipient(profile: AiProfile, model: string): DataRecipient | null {
  if (runsLocally(profile, model)) return null;
  const provider = PROVIDERS[profile.id];
  if (provider) return { key: profile.id, name: provider };
  if (runsLocally(profile)) return { key: `${profile.id}:cloud`, name: `die Cloud von ${profile.label}` };
  return { key: `${profile.id}:${profile.baseUrl ?? ""}`, name: hostOf(profile.baseUrl) ?? profile.label };
}

export function footageRecipient(recipient: DataRecipient | null): DataRecipient | null {
  return recipient && { ...recipient, key: `studio:${recipient.key}`, footage: true };
}

function hostOf(url: string | null) {
  try { return new URL(url ?? "").host; }
  catch { return null; }
}
