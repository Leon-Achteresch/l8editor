import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { requireSavedPropertyDrafts } from "../../../keyframes/loop/lib/pending-property-draft";
import { peakDelta, peakSettings, readPeakPlan } from "../lib/peak-pattern";
import type { PeakFormProps, PeakPlan } from "../types/peak-pattern";

export function usePeakPattern({ property, context, path, onApplying, onClose }: PeakFormProps) {
  const query = useQueryClient();
  const [start, setStart] = useState(String(context.time));
  const [duration, setDuration] = useState("1");
  const [fraction, setFraction] = useState("50");
  const [delta, setDelta] = useState(() => peakDelta(property.value, path));
  const [plan, setPlan] = useState<PeakPlan | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [operation, setOperation] = useState<"preview" | "apply" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const lock = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const disabled = context.busy || operation !== null;
  const settings = peakSettings(start, duration, fraction, delta);
  const clearPlan = () => {
    setPlan(null);
    setConfirmed(false);
  };
  const change = (set: (value: string) => void) => (value: string) => {
    if (disabled || lock.current) return;
    set(value);
    clearPlan();
    setError(null);
  };
  const run = async (kind: "preview" | "apply", work: () => Promise<void>) => {
    if (disabled || lock.current) return;
    lock.current = true;
    setOperation(kind);
    setError(null);
    if (kind === "apply") onApplying(true);
    try {
      requireSavedPropertyDrafts();
      await work();
    } catch (cause) {
      if (mounted.current) {
        clearPlan();
        setError(errorMessage(cause, "Puls konnte nicht verarbeitet werden."));
      }
    } finally {
      lock.current = false;
      if (mounted.current) {
        setOperation(null);
        if (kind === "apply") onApplying(false);
      }
    }
  };

  const preview = () => {
    if (!settings) return;
    return run("preview", async () => {
      clearPlan();
      const target = { comp: context.comp, layer: context.layer, prop: property.uid };
      const result = await query.fetchQuery({
        queryKey: ["peak-plan", context.projectGeneration, context.revision, target, path, context.time, context.selectedKeys, settings],
        queryFn: () => readPeakPlan(target, settings, path),
        staleTime: 0,
        gcTime: 0,
        retry: false,
      });
      if (mounted.current) setPlan(result);
    });
  };

  const apply = () => {
    if (!plan?.changed || !confirmed) return;
    return run("apply", async () => {
      setConfirmed(false);
      const ok = await context.execute("anim.applyPeakPattern", {
        target: plan.target,
        settings: plan.settings,
        expectedPlan: plan,
        confirmPattern: true,
      });
      if (!mounted.current) return;
      if (!ok) throw new Error("Puls konnte nicht gesetzt werden. Prüfe den Bereich erneut.");
      onClose();
    });
  };

  return {
    start, duration, fraction, delta, plan, confirmed, setConfirmed, error, disabled,
    pending: operation !== null, applying: operation === "apply", valid: settings !== null,
    changeStart: change(setStart), changeDuration: change(setDuration),
    changeFraction: change(setFraction), changeDelta: change(setDelta),
    preview, apply,
  };
}
