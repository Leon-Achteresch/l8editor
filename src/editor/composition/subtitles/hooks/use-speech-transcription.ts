import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { loadProfiles } from "@/features/ai-chat/lib/ai-profiles";
import { dataRecipient } from "@/features/privacy/lib/data-recipient";
import { cancelTranscription, DEFAULT_TRANSCRIPTION_MODEL, transcribeComp, transcriptionProfiles } from "../lib/speech-transcription";
import type { AiProfile, AiProfileId } from "@/features/ai-chat/types/ai-profile";
import type { SpeechTranscriptionProps } from "../types/speech-transcription";

export function useSpeechTranscription({ comp, disabled, onText }: SpeechTranscriptionProps) {
  const [profiles, setProfiles] = useState<AiProfile[] | null>(null);
  const [chosen, setChosen] = useState<AiProfileId | null>(null);
  const [model, setModel] = useState(DEFAULT_TRANSCRIPTION_MODEL);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const running = useRef<string | null>(null);
  useEffect(() => {
    mounted.current = true;
    loadProfiles().then(
      (loaded) => { if (mounted.current) setProfiles(transcriptionProfiles(loaded)); },
      (cause) => {
        if (!mounted.current) return;
        setProfiles([]);
        setError(errorMessage(cause, "KI-Profile konnten nicht geladen werden."));
      },
    );
    return () => {
      mounted.current = false;
      if (running.current) cancelTranscription(running.current);
    };
  }, []);
  const profile = chosen ?? profiles?.[0]?.id ?? null;
  const locked = disabled || pending;
  const current = profiles?.find((item) => item.id === profile);
  const recipient = current ? dataRecipient(current, model.trim()) : null;
  async function transcribe() {
    if (!profile || locked || !model.trim()) return;
    const id = crypto.randomUUID();
    running.current = id;
    setPending(true);
    setError(null);
    try {
      const text = await transcribeComp(id, profile, model.trim(), comp);
      if (mounted.current) onText(text);
    } catch (cause) {
      if (mounted.current) setError(errorMessage(cause, "Transkription fehlgeschlagen."));
    } finally {
      running.current = null;
      if (mounted.current) setPending(false);
    }
  }
  return {
    loading: profiles === null,
    options: (profiles ?? []).map((item) => ({ value: item.id, label: item.label })),
    profile, choose: (value: string) => setChosen(profiles?.find((item) => item.id === value)?.id ?? null),
    model, setModel, recipient, pending, locked, error, transcribe,
  };
}
