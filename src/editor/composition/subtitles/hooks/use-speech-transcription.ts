import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { loadProfiles } from "@/features/ai-chat/lib/ai-profiles";
import { DEFAULT_TRANSCRIPTION_MODEL, transcribeComp, transcriptionProfiles } from "../lib/speech-transcription";
import type { AiProfile, AiProfileId } from "@/features/ai-chat/types/ai-profile";
import type { SpeechTranscriptionProps } from "../types/speech-transcription";

export function useSpeechTranscription({ comp, disabled, onText }: SpeechTranscriptionProps) {
  const [profiles, setProfiles] = useState<AiProfile[] | null>(null);
  const [chosen, setChosen] = useState<AiProfileId | null>(null);
  const [model, setModel] = useState(DEFAULT_TRANSCRIPTION_MODEL);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    loadProfiles().then(
      (loaded) => { if (mounted.current) setProfiles(transcriptionProfiles(loaded)); },
      () => { if (mounted.current) setProfiles([]); },
    );
    return () => { mounted.current = false; };
  }, []);
  const profile = chosen ?? profiles?.find((item) => item.id === "custom")?.id ?? profiles?.[0]?.id ?? null;
  const locked = disabled || pending;
  async function transcribe() {
    if (!profile || locked || !model.trim()) return;
    setPending(true);
    setError(null);
    try {
      const text = await transcribeComp(profile, model.trim(), comp);
      if (mounted.current) onText(text);
    } catch (cause) {
      if (mounted.current) setError(errorMessage(cause, "Transkription fehlgeschlagen."));
    } finally {
      if (mounted.current) setPending(false);
    }
  }
  return {
    loading: profiles === null,
    options: (profiles ?? []).map((item) => ({ value: item.id, label: item.label })),
    profile, choose: (value: string) => setChosen(profiles?.find((item) => item.id === value)?.id ?? null),
    model, setModel, pending, locked, error, transcribe,
  };
}
