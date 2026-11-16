import { useContext, useEffect, useRef, useState } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { save } from "@tauri-apps/plugin-dialog";
import { errorMessage } from "@/lib/error-message";
import { engineCall } from "../../lib/engine";
import { effectPresetContextSchema, effectValuesFileName, effectValuesQueryOptions, savedEffectValuesSchema } from "../lib/effect-values";
import type { EffectActionsProps, SaveEffectValuesFeedback } from "../types/effect-actions";

export function useSaveEffectValues({ effect, context }: EffectActionsProps) {
  const client = useContext(QueryClientContext);
  const key = `${context.projectGeneration ?? 0}:${context.comp}:${context.layer}:${effect.uid}:${context.time}`;
  const current = useRef({ key });
  if (current.current.key !== key) current.current = { key };
  const target = current.current;
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<SaveEffectValuesFeedback | null>(null);
  async function saveValues() {
    if (context.busy || locked.current) return;
    locked.current = true;
    setPending(true);
    setFeedback(null);
    try {
      const source = effectPresetContextSchema.parse(await engineCall("anim.effectPresetContext", { comp: context.comp, layer: context.layer, effect: effect.uid }));
      if (!mounted.current || current.current !== target) return;
      if (source.comp !== context.comp || source.layer !== context.layer || source.effect !== effect.uid) throw new Error("Effektauswahl ist nicht mehr aktuell.");
      const path = await save({ title: "Effektstartwerte speichern", defaultPath: effectValuesFileName(effect.name), filters: [{ name: "Effektpreset", extensions: ["ecpreset"] }] });
      if (!path || !mounted.current || current.current !== target) return;
      const result = savedEffectValuesSchema.parse(await engineCall("anim.saveEffectValues", { comp: context.comp, layer: context.layer, effect: effect.uid, time: context.time, path, expectedRevision: source.revision }));
      if (result.path !== path) throw new Error("Unerwartetes Speicherziel.");
      await client?.invalidateQueries({ queryKey: effectValuesQueryOptions.queryKey });
      if (mounted.current && current.current === target) setFeedback({ target, message: result.warning ?? `${result.name} gespeichert. In Effekte → Eigene Startwerte verfügbar.`, error: !result.registered });
    } catch (cause) {
      if (mounted.current && current.current === target) setFeedback({ target, message: errorMessage(cause, "Startwerte konnten nicht gespeichert werden."), error: true });
    } finally { locked.current = false; setPending(false); }
  }
  return { saveValues, pending, feedback: feedback?.target === target ? feedback : null };
}
