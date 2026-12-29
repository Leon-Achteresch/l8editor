import { useEffect, useEffectEvent, useState } from "react";
import { z } from "zod";
import { engineCall } from "@/editor/lib/engine";
import { errorMessage } from "@/lib/error-message";
import type { SpeechModels } from "../types/speech-model";

const POLL_MS = 1_000;
const FAILED = "Das Sprachmodell konnte nicht geladen werden.";
const modelsSchema = z.object({
  models: z.array(z.object({ id: z.string(), name: z.string(), size: z.number(), installed: z.boolean(), recommended: z.boolean().optional() })),
  busy: z.unknown(), progress: z.object({ fraction: z.number() }).nullish(), error: z.string().nullish(),
});

async function readModels(): Promise<SpeechModels> {
  return modelsSchema.parse(await engineCall("speech.models"));
}

export function useSpeechModel(onLoaded: () => void) {
  const [state, setState] = useState<SpeechModels | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const finish = useEffectEvent((next: SpeechModels) => {
    setLoading(false);
    if (next.error) setError(next.error);
    else if (loading && next.models.some((candidate) => candidate.installed)) onLoaded();
  });

  useEffect(() => {
    let active = true;
    const read = () => readModels().then(
      (next) => {
        if (!active) return;
        setState(next);
        if (!next.busy) finish(next);
      },
      (cause: unknown) => { if (active) { setLoading(false); setError(errorMessage(cause, FAILED)); } },
    );
    void read();
    const timer = loading ? setInterval(() => void read(), POLL_MS) : undefined;
    return () => { active = false; clearInterval(timer); };
  }, [loading]);

  const model = state?.models.find((candidate) => candidate.recommended) ?? state?.models.at(0) ?? null;

  async function load() {
    if (!model) return;
    setError(null);
    try {
      await engineCall("speech.model.download", { id: model.id });
      setLoading(true);
    } catch (cause) { setError(errorMessage(cause, FAILED)); }
  }

  return { model, error, loading, installed: state?.models.some((candidate) => candidate.installed) === true, share: state?.progress?.fraction ?? 0, load };
}
