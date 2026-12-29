import { useEffect, useState } from "react";
import { goalHint } from "../lib/guide-hints";
import type { GuideRun, GuideWorld } from "../types/guide-run";

const AFTER_ATTEMPT_MS = 1_200;
const AFTER_WAITING_MS = 20_000;

export function useStepHint(run: GuideRun, world: GuideWorld, atTarget: boolean) {
  const hint = goalHint(run.guide.steps[run.index].done, world, run);
  const [first, setFirst] = useState({ index: run.index, hint });
  const [due, setDue] = useState<string | null>(null);
  if (first.index !== run.index) { setFirst({ index: run.index, hint }); setDue(null); }
  const attempted = first.index === run.index && first.hint !== hint;
  useEffect(() => {
    if (!atTarget || !hint) return;
    const timer = window.setTimeout(() => setDue(hint), attempted ? AFTER_ATTEMPT_MS : AFTER_WAITING_MS);
    return () => window.clearTimeout(timer);
  }, [run.index, hint, attempted, atTarget]);
  return atTarget && due !== null && (due === hint || attempted) ? hint : null;
}
