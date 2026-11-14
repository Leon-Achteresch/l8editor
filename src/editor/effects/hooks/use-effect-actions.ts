import { errorMessage } from "@/lib/error-message";
import { useRef, useState } from "react";
import type { EffectAction, EffectActionsProps } from "../types/effect-actions";

export function useEffectActions({ effect, context }: EffectActionsProps) {
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = `${context.comp}:${context.layer}:${effect.uid}`;
  const currentTarget = useRef(target);
  currentTarget.current = target;
  async function run(command: EffectAction) {
    if (context.busy || locked.current) return;
    locked.current = true; setPending(true); setError(null);
    try {
      if (!await context.execute(command, { comp: context.comp, layer: context.layer, effect: effect.uid }) && currentTarget.current === target) {
        setError("Effekt konnte nicht geändert werden.");
      }
    } catch (cause) {
      if (currentTarget.current === target) setError(errorMessage(cause, "Effekt konnte nicht geändert werden."));
    } finally { locked.current = false; setPending(false); }
  }
  return { run, disabled: context.busy || pending, error };
}
