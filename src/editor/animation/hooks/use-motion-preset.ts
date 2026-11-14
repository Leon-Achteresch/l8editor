import { errorMessage } from "@/lib/error-message";
import { useRef, useState } from "react";
import { motionPresetBatch } from "../lib/motion-preset";
import type { MotionPreset, MotionPresetOptions, MotionPresetsProps } from "../types/motion-preset";

export function useMotionPreset({ tree, context }: MotionPresetsProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  async function apply(preset: MotionPreset, options?: MotionPresetOptions) {
    if (context.busy || locked.current) return;
    locked.current = true;
    setMessage(null);
    setError(null);
    try {
      const batch = motionPresetBatch(preset, tree, context, options);
      setPending(true);
      if (await context.execute("engine.batch", batch)) setMessage("Animation hinzugefügt. Rückgängig mit ⌘ / Ctrl + Z.");
      else setError("Animation konnte nicht hinzugefügt werden.");
    } catch (cause) {
      setError(errorMessage(cause, "Animation konnte nicht hinzugefügt werden."));
    } finally { locked.current = false; setPending(false); }
  }
  return { apply, message, error, pending };
}
