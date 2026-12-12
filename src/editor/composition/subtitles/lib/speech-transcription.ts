import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { AiProfile, AiProfileId } from "@/features/ai-chat/types/ai-profile";

export const DEFAULT_TRANSCRIPTION_MODEL = "whisper-1";

export function transcriptionProfiles(profiles: AiProfile[]) {
  return profiles.filter((profile) => profile.ready && profile.id !== "anthropic");
}

export async function transcribeComp(profile: AiProfileId, model: string, comp: number) {
  return z.string().min(1).parse(await invoke<unknown>("ai_transcribe", { id: crypto.randomUUID(), profile, model, comp }));
}
