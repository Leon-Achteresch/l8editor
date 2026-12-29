import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { errorMessage } from "@/lib/error-message";
import { AddonPlayer } from "../lib/addon-player";
import { renderAddonPreview, stopAddonPreview } from "../lib/addon-preview";
import type { AddonPlan, AddonPreviewRequest, AddonPreviewState } from "../types/addon-preview";

const TYPING_PAUSE_MS = 140;

export function useAddonPreview({ target, values }: AddonPreviewRequest): AddonPreviewState {
  const reducedMotion = useReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const progress = useRef<HTMLSpanElement>(null);
  const player = useRef<AddonPlayer | null>(null);
  const [plan, setPlan] = useState<AddonPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(true);
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [rested, setRested] = useState(false);
  const playing = !rested && (wanted ?? !reducedMotion);
  const key = JSON.stringify({ target, values });

  useEffect(() => {
    if (!canvas.current || !progress.current) return;
    const created = new AddonPlayer(canvas.current, progress.current, () => setRested(true));
    player.current = created;
    return () => { created.dispose(); player.current = null; };
  }, []);

  useEffect(() => {
    if (playing) player.current?.play();
    else player.current?.pause();
  }, [playing]);

  useEffect(() => {
    let live = true;
    const request: AddonPreviewRequest = JSON.parse(key);
    const timer = window.setTimeout(() => {
      setPending(true);
      renderAddonPreview(request, {
        onPlan: (next) => { if (live) { player.current?.load(next); setPlan(next); setError(null); setRested(false); } },
        onFrame: (index, pixels) => { if (live) player.current?.add(index, pixels); },
      }).catch((cause: unknown) => { if (live) setError(errorMessage(cause, "Die Vorschau konnte nicht erstellt werden.")); })
        .finally(() => { if (live) setPending(false); });
    }, TYPING_PAUSE_MS);
    return () => { live = false; window.clearTimeout(timer); };
  }, [key]);

  useEffect(() => () => { void stopAddonPreview(); }, []);

  return { canvas, progress, plan, error, pending, playing, toggle: () => { setRested(false); setWanted(!playing); } };
}
