import { draftKey } from "../../lib/studio-state";
import { useStudioStore } from "../../lib/studio-store";
import { SILENT_VOICE, useVoiceStore } from "../lib/voice-store";
import type { VoiceState } from "../types/voice";

export function useVoice<T>(select: (voice: VoiceState) => T): T {
  const chat = useStudioStore(draftKey);
  return useVoiceStore((voices) => select(voices[chat] ?? SILENT_VOICE));
}
