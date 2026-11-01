import { useState } from "react";
import { motionPresetBatch } from "../lib/motion-preset";
import type { MotionPreset, MotionPresetsProps } from "../types/motion-preset";

export function useMotionPreset({ tree, context }: MotionPresetsProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function apply(preset: MotionPreset) {
    if (context.busy || pending) return;
    setMessage(null);
    setError(null);
    try {
      const batch = motionPresetBatch(preset, tree, context);
      setPending(true);
      if (await context.execute("engine.batch", batch)) setMessage("Animation hinzugefügt. Rückgängig mit ⌘ / Ctrl + Z.");
      else setError("Animation konnte nicht hinzugefügt werden.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Animation konnte nicht hinzugefügt werden.");
    } finally { setPending(false); }
  }
  return { apply, message, error, pending };
}
