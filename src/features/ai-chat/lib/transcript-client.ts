import { invoke } from "@tauri-apps/api/core";
import { transcriptSchema } from "./chat-schemas";
import { withRecentImages } from "./recent-images";
import type { Transcript } from "../types/ai-chat";

export async function loadTranscript(project: string): Promise<Transcript | null> {
  return transcriptSchema.nullable().parse(await invoke<unknown>("ai_transcript_load", { project }));
}

export async function saveTranscript(project: string, { messages, pendingResults, local }: Transcript): Promise<void> {
  await invoke("ai_transcript_save", { project, transcript: { messages: withRecentImages(messages, 0), pendingResults, local } });
}

export async function deleteTranscript(project: string): Promise<void> {
  await invoke("ai_transcript_delete", { project });
}
