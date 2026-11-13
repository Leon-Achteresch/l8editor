import { errorMessage } from "@/lib/error-message";
import { useMemo, useRef, useState } from "react";
import { z } from "zod";
import { createMatchCutMeasure } from "../lib/measure-match-cut-text";
import { createMatchCutPlan } from "../lib/text-match-cut-plan";
import { matchCutBatch } from "../lib/text-match-cut-batch";
import { DEFAULT_MATCH_CUT_SETTINGS } from "../lib/text-match-cut-settings";
import type { TextMatchCutSettings } from "../types/text-match-cut";
import type { AddonsProps } from "../types/addons";

export function useTextMatchCut({ busy, execute }: AddonsProps) {
  const [settings, setSettings] = useState(DEFAULT_MATCH_CUT_SETTINGS);
  const [playing, setPlaying] = useState(false);
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const preview = useMemo(() => {
    try { return { plan: createMatchCutPlan(settings, createMatchCutMeasure()), error: null }; }
    catch (cause) {
      const message = cause instanceof z.ZodError ? cause.issues[0]?.message : cause instanceof Error ? cause.message : "Die Vorschau konnte nicht erstellt werden.";
      return { plan: null, error: message ?? "Bitte prüfe deine Eingaben." };
    }
  }, [settings]);

  function change<K extends keyof TextMatchCutSettings>(key: K, value: TextMatchCutSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setError(null);
    setCreated(false);
    setPlaying(false);
  }

  async function generate() {
    if (busy || locked.current || !preview.plan) return;
    locked.current = true;
    setPending(true);
    setError(null);
    setCreated(false);
    setPlaying(false);
    try {
      if (await execute("engine.batch", matchCutBatch(preview.plan))) setCreated(true);
      else setError("Match Cut konnte nicht erstellt werden. Bitte erneut versuchen.");
    } catch (cause) {
      setError(errorMessage(cause, "Match Cut konnte nicht erstellt werden."));
    } finally { locked.current = false; setPending(false); }
  }

  return { settings, change, plan: preview.plan, error: error ?? preview.error, playing, setPlaying, pending, created, generate };
}
