import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { AiProfile, AiProfileId } from "@/features/ai-chat/types/ai-profile";

export const DEFAULT_TRANSCRIPTION_MODEL = "whisper-1";
const TRANSCRIPTION_PROFILE: AiProfileId = "custom";

export function transcriptionProfiles(profiles: AiProfile[]) {
  return profiles.filter((profile) => profile.ready && profile.id === TRANSCRIPTION_PROFILE);
}

export async function transcribeComp(id: string, profile: AiProfileId, model: string, comp: number) {
  return z.string().min(1).parse(await invoke<unknown>("ai_transcribe", { id, profile, model, comp }));
}

export function cancelTranscription(id: string) {
  void invoke("ai_cancel", { id }).catch(() => undefined);
}
