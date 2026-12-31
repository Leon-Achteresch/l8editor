import { useEffect, useEffectEvent } from "react";
import type { RefObject } from "react";
import { useStudioLayoutStore } from "../../shell/lib/studio-layout-store";
import type { StudioTurnModel } from "../types/studio-turn-model";

const FOUND_MS = 1_600;

export function useFoundTurn(log: RefObject<HTMLDivElement | null>, thread: string | null, turns: StudioTurnModel[], release: () => void) {
  const wanted = useStudioLayoutStore((state) => state.jump !== null && state.jump.thread === thread ? state.jump : null);
  const ready = turns.length > 0;
  const show = useEffectEvent((position: number) => {
    const turn = turns.findLast((candidate) => candidate.start <= position) ?? turns[0];
    const element = log.current?.querySelector<HTMLElement>(`[data-turn="${turn.key}"]`);
    if (!element) return;
    release();
    element.scrollIntoView({ block: "start" });
    element.dataset.found = "";
    setTimeout(() => { delete element.dataset.found; }, FOUND_MS);
  });
  useEffect(() => {
    if (!wanted || !ready) return;
    show(wanted.position);
    useStudioLayoutStore.setState({ jump: null });
  }, [wanted, ready]);
}
