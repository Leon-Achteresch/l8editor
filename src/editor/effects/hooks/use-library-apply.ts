import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { engineCall } from "../../lib/engine";
import { effectPresetContextSchema } from "../lib/effect-values";
import { highestLayerUid } from "../lib/highest-layer-uid";
import { addsLayer } from "../lib/layer-fit";
import { motionParams } from "../lib/motion-options";
import { readMotionState } from "../lib/motion-presets";
import type { LibraryApplyContext, LibraryApplyRequest, LibraryEntry, LibraryFeedback, LibraryTarget, LiveMotion } from "../types/effect-library";
import type { MotionOptions } from "../types/motion-preset";

const describe = (entry: LibraryEntry, notes: string[] = []) => [`${entry.name} hinzugefügt.`, ...notes].join(" ");

export function useLibraryApply({ context, stage = null, onApplied }: LibraryApplyContext) {
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<LibraryFeedback | null>(null);
  const generation = stage?.projectGeneration ?? context?.projectGeneration ?? 0;
  const comp = context?.comp ?? stage?.comp;
  const execute = context?.execute ?? stage?.execute;
  const busy = stage ? stage.busy : context?.busy ?? true;
  const selected = stage?.selected.length ? stage.selected.join() : context ? String(context.layer) : "";
  const key = comp === undefined || !selected ? null : `${generation}:${comp}:${selected}`;
  const currentTarget = useRef<LibraryTarget>({ key });
  if (currentTarget.current.key !== key) currentTarget.current = { key };
  const target = currentTarget.current;

  const run = useCallback(async (entry: LibraryEntry, layers: number[], options?: MotionOptions, swap = false) => {
    if (comp === undefined || !execute) return false;
    if (entry.motion && options) return execute("motion.apply", { ...motionParams(entry.motion, options, comp, layers), ...(swap && { replace: "similar" }) });
    if (entry.kind !== "effectValues") return execute("effect.apply", { comp, layers, effect: entry.id });
    const [layer] = layers;
    const destination = effectPresetContextSchema.parse(await engineCall("anim.effectPresetContext", { comp, layer }));
    if (!mounted.current || currentTarget.current !== target) return null;
    if (destination.comp !== comp || destination.layer !== layer || destination.effect !== null) throw new Error("Zielebene ist nicht mehr aktuell.");
    return execute("anim.applyPreset", { comp, layers: [layer], path: entry.id, effectValuesOnly: true, expectedRevision: destination.revision });
  }, [comp, execute, target]);

  const apply = useCallback(async (entry: LibraryEntry, { options, layers, swap }: LibraryApplyRequest = {}) => {
    const adding = addsLayer(entry);
    const ids = adding ? [] : layers ?? (selected ? selected.split(",").map(Number) : []);
    if ((!ids.length && !adding) || comp === undefined || !execute || busy || locked.current || entry.error) return;
    const dropped = layers ? `${generation}:${comp}:${layers.join()}` : null;
    const reachable = () => mounted.current && (adding || currentTarget.current === target || (dropped !== null && currentTarget.current.key === dropped));
    const report = (message: string | null, error: string | null, live?: LiveMotion) => {
      if (reachable()) setFeedback({ target: currentTarget.current, addedAfter, message, error, live });
    };
    let addedAfter = adding ? 0 : stage?.highestUid?.() ?? 0;
    locked.current = true;
    setFeedback(null);
    setPending(true);
    try {
      if (dropped !== null && !adding && dropped !== key) {
        addedAfter = await highestLayerUid(comp, ids[0]);
        if (!await execute("layer.select", { comp, layers: ids })) return;
      }
      const success = await run(entry, ids, options, swap);
      if (success === null) return;
      if (success && (entry.kind !== "effectValues" || reachable())) onApplied(entry.key);
      if (!success) { report(null, `${entry.name} konnte nicht angewendet werden.`); return; }
      const state = entry.motion ? await readMotionState().catch(() => null) : null;
      report(describe(entry, state?.notes), null, state?.preset === entry.id ? { key: entry.key, start: state.start } : undefined);
    } catch (cause) {
      report(null, errorMessage(cause, "Anwenden fehlgeschlagen."));
    } finally {
      locked.current = false;
      if (mounted.current) setPending(false);
    }
  }, [busy, comp, execute, generation, key, onApplied, run, selected, stage, target]);

  const next = useRef<{ entry: LibraryEntry; options: MotionOptions } | null>(null);
  const tuning = useRef<LibraryTarget | null>(null);
  const tune = useCallback(async (entry: LibraryEntry, options: MotionOptions) => {
    next.current = { entry, options };
    if (tuning.current === target || comp === undefined || !execute) return;
    tuning.current = target;
    const layers = selected.split(",").map(Number);
    try {
      while (next.current && mounted.current && currentTarget.current === target) {
        const { entry: current, options: wanted } = next.current;
        next.current = null;
        if (!current.motion) return;
        const state = await readMotionState();
        const live = state?.preset === current.id && state.layers.join() === layers.join();
        const success = live && await execute("motion.apply", { ...motionParams(current.motion, wanted, comp, layers), replace: true });
        const tuned = success ? await readMotionState() : null;
        setFeedback((shown) => shown?.target !== target ? shown : { ...shown, message: tuned ? describe(current, tuned.notes) : null, live: tuned ? { key: current.key, start: tuned.start } : undefined });
        if (!success) return;
      }
    } catch (cause) {
      setFeedback({ target, message: null, error: errorMessage(cause, "Anpassen fehlgeschlagen.") });
    } finally { if (tuning.current === target) { next.current = null; tuning.current = null; } }
  }, [comp, execute, selected, target]);

  const shown = feedback?.target === target ? feedback : null;
  return { apply, tune, pending, message: shown?.message ?? null, error: shown?.error ?? null, live: shown?.live ?? null, addedAfter: shown?.addedAfter ?? 0 };
}
