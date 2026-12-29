import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { FALLBACK_TRANSITION, defaultTransitionQuery, saveDefaultTransition } from "../lib/default-transition";
import { MAX_TRANSITION_SECONDS } from "../lib/edge-time";
import type { TransitionLibraryProps, TransitionScope } from "../types/transition-library";
import type { TransitionSettings } from "../types/transitions";

export function useTransitionLibrary({ execute, busy, frameRate, selectedCount, active }: TransitionLibraryProps) {
  const queries = useQueryClient();
  const standard = useQuery({ ...defaultTransitionQuery, enabled: active });
  const [changes, setChanges] = useState<Partial<TransitionSettings>>({});
  const [durationText, setDurationText] = useState<string | null>(null);
  const [scope, setScope] = useState<TransitionScope>("both");
  const [pending, setPending] = useState(false);
  const base = standard.data ?? FALLBACK_TRANSITION;
  const typed = durationText === null ? base.duration : durationText.trim() === "" ? Number.NaN : Number(durationText.replace(",", "."));
  const valid = typed >= 0.5 / frameRate && typed <= MAX_TRANSITION_SECONDS;
  const settings: TransitionSettings = { ...base, ...changes, duration: valid ? typed : base.duration };
  const save = useMutation({
    mutationFn: () => saveDefaultTransition(settings),
    onSuccess: () => queries.setQueryData(defaultTransitionQuery.queryKey, settings),
  });
  const edge = scope === "cuts" && selectedCount < 2 ? "both" : scope;
  const canApply = !busy && !pending && valid && selectedCount > 0;

  async function apply() {
    if (!canApply) return;
    setPending(true);
    try {
      await execute("transition.apply", { edge, ...settings });
    } finally {
      setPending(false);
    }
  }

  return {
    settings, valid, scope: edge, setScope, canApply, pending, apply,
    duration: durationText ?? String(base.duration), setDuration: setDurationText,
    change: (next: Partial<TransitionSettings>) => { save.reset(); setChanges((current) => ({ ...current, ...next })); },
    standard: base.kind,
    isStandard: base.kind === settings.kind && base.direction === settings.direction && base.curve === settings.curve && base.duration === settings.duration,
    saveStandard: () => save.mutate(), saving: save.isPending,
    error: save.isError ? errorMessage(save.error, "Der Standard konnte nicht gespeichert werden.") : null,
  };
}
