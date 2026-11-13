import { errorMessage } from "@/lib/error-message";
import { useEffect, useRef, useState } from "react";
import { cancelTracking } from "../lib/tracking-cancellation";
import { hitLayer } from "../lib/geometry";
import { trackingBatch, trackingSources } from "../lib/tracking";
import type { CanvasTrackingOptions, TrackingContext, TrackingSelection, TrackingRun } from "../types/tracking";
import type { Point } from "../types/scene";

export function useCanvasTracking({ comp, layers, selected, time, busy, execute }: CanvasTrackingOptions) {
  const [selection, setSelection] = useState<TrackingSelection | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const mounted = useRef(true);
  const activeRun = useRef<TrackingRun | null>(null);
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const run = activeRun.current;
      if (run && !run.cancellation) run.cancellation = cancelTracking(run.id).catch(() => {
        console.error("Tracking-Abbruch beim Schließen fehlgeschlagen."); return false;
      });
    };
  }, []);
  const target = selected.length === 1 ? layers.find((layer) => layer.id === selected[0] && layer.editable && !layer.locked) : undefined;
  const sources = trackingSources(comp, layers, target?.id);
  const source = sources.find((layer) => layer.id === selection?.pick.source.id);
  const key = `${comp.id}:${target?.id}:${time}`;
  const currentContext = useRef<TrackingContext>({ key });
  if (currentContext.current.key !== key) currentContext.current = { key };
  const context = currentContext.current;
  const pick = selection?.context === context && source && target ? { source, target, point: selection.pick.point } : null;
  if (selection && !pick) { setSelection(null); setError(null); }
  const canTrack = Boolean(target && sources.length);
  const choosePoint = (point: Point) => {
    if (busy || locked.current) return;
    const source = hitLayer(sources, point, []);
    if (source && target) { setSelection({ context, pick: { source, target, point } }); setError(null); }
  };
  const sourceClip = comp.layers.find((layer) => layer.id === pick?.source.id);
  const end = Math.min(comp.duration, sourceClip?.out ?? comp.duration) - 1 / comp.frameRate;
  const track = async (featureSize: number) => {
    if (busy || locked.current || !pick || !Number.isFinite(time) || !Number.isFinite(comp.frameRate) || comp.frameRate <= 0 || time < (sourceClip?.in ?? 0) || time >= end || !Number.isFinite(featureSize) || featureSize < 8 || featureSize > 256) return false;
    locked.current = true; setPending(true); setCancelling(false); setError(null);
    const run: TrackingRun = { id: crypto.randomUUID(), cancellation: null };
    activeRun.current = run;
    try {
      const success = await execute("engine.batch", { ...trackingBatch(comp.id, time, end, pick, featureSize), cancellationId: run.id });
      const interrupted = await (run.cancellation ?? Promise.resolve(false));
      if (mounted.current && currentContext.current === context) {
        if (success || interrupted) { setSelection(null); setError(null); }
        else setError("Bewegung konnte nicht übernommen werden.");
      }
      return success && mounted.current && currentContext.current === context;
    } catch (cause) {
      if (mounted.current && currentContext.current === context) setError(errorMessage(cause, "Bewegung konnte nicht analysiert werden."));
      return false;
    } finally {
      activeRun.current = null; locked.current = false;
      if (mounted.current) { setPending(false); setCancelling(false); }
    }
  };
  const cancel = () => {
    const run = activeRun.current;
    if (!run) { setSelection(null); setError(null); return; }
    if (run.cancellation) return;
    setCancelling(true); setError(null);
    run.cancellation = cancelTracking(run.id).then((accepted) => {
      if (!accepted && activeRun.current === run) {
        run.cancellation = null;
        if (mounted.current) { setCancelling(false); setError("Abbruch noch nicht möglich. Erneut versuchen."); }
      }
      return accepted;
    }).catch(() => {
      if (activeRun.current === run) {
        run.cancellation = null;
        if (mounted.current) { setCancelling(false); setError("Analyse konnte nicht abgebrochen werden. Erneut versuchen."); }
      }
      return false;
    });
  };
  useEffect(() => {
    if (!pending) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      if (document.querySelector('[role="dialog"], dialog[open], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      event.preventDefault(); event.stopImmediatePropagation(); cancel();
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [pending, cancel]);
  return { pick, canTrack, choosePoint, end, track, pending, cancelling, error, cancel };
}
