import { useState } from "react";
import { MAX_TRANSITION_SECONDS, snapToFrame } from "../lib/edge-time";
import type { TransitionFormProps } from "../types/transitions";

export function useTransitionForm({ clip, side, medium, edge, frameRate, disabled, execute, onRemoved }: TransitionFormProps) {
  const saved = edge.window ? edge.window[1] - edge.window[0] : edge.duration;
  const text = String(Number(saved.toFixed(3)));
  const [draft, setDraft] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const busy = disabled || pending;
  const seconds = draft === null ? saved : draft.trim() === "" ? Number.NaN : Number(draft.replace(",", "."));
  const valid = seconds >= 1 / frameRate / 2 && seconds <= MAX_TRANSITION_SECONDS;

  async function run(command: string, params: Record<string, unknown>) {
    if (busy) return false;
    setPending(true);
    try {
      return await execute(command, params);
    } finally {
      setPending(false);
    }
  }
  const change = (params: Record<string, unknown>) => run("transition.edit", { layer: clip.id, edge: side, media: medium, ...params });

  return {
    busy, valid, change, duration: draft ?? text, setDuration: setDraft,
    async saveDuration() {
      if (draft === null || !valid) return;
      const next = snapToFrame(seconds, frameRate);
      if (Math.abs(next - saved) > 1e-4) await change({ duration: next });
      setDraft(null);
    },
    async remove() {
      if (await run("transition.remove", { layers: [clip.id], edge: side, media: medium })) onRemoved();
    },
  };
}
