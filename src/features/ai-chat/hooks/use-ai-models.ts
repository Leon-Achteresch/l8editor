import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { pickModel, readModelChoice, storeModelChoice } from "../lib/ai-model-choice";
import { loadModels } from "../lib/ai-profiles";
import type { AiModelList } from "../types/ai-model-list";
import type { AiProfile, AiProfileId } from "../types/ai-profile";

export function useAiModels(profile: AiProfile | null, ready: boolean) {
  const [list, setList] = useState<AiModelList | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [choices, setChoices] = useState<Partial<Record<AiProfileId, string>>>({});
  const id = profile?.id ?? null;
  const label = profile?.label ?? "";
  const request = `${id}:${profile?.baseUrl ?? ""}:${attempt}`;

  useEffect(() => {
    if (!id || !ready) return;
    let active = true;
    loadModels(id).then(
      (models) => { if (active) setList({ request, models, error: models.length ? null : `${label} hat kein Modell geladen.` }); },
      (cause: unknown) => { if (active) setList({ request, models: [], error: errorMessage(cause, `${label} ist nicht erreichbar.`) }); },
    );
    return () => { active = false; };
  }, [id, label, ready, request]);

  const current = ready && list?.request === request ? list : null;
  const models = current?.models ?? [];
  const stored = id ? choices[id] ?? readModelChoice(id) : null;
  const model = ready ? pickModel(models, stored, profile?.defaultModel ?? null) : null;

  function choose(next: string) {
    if (!id) return;
    setChoices((previous) => ({ ...previous, [id]: next }));
    storeModelChoice(id, next);
  }

  return {
    models,
    model,
    loading: Boolean(id && ready && !current),
    error: current?.error ?? null,
    choose,
    retry: () => setAttempt((value) => value + 1),
  };
}
