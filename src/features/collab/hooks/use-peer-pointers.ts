import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { createGlide } from "../lib/glide";
import { peerPresences } from "../lib/peer-presence";
import type { Glide } from "../types/glide";
import type { PlacePointer } from "../types/view";

export function usePeerPointers(comp: number, place: PlacePointer) {
  const reduced = useReducedMotion();
  const reducedNow = useRef(reduced);
  useEffect(() => { reducedNow.current = reduced; }, [reduced]);
  const glides = useRef(new Map<number, Glide>());
  const update = useEffectEvent(() => {
    for (const [id, glide] of glides.current) {
      const seen = peerPresences.get().get(id);
      const position = seen?.pointer && seen.comp === comp ? place(seen.pointer) : null;
      if (position) glide.to(...position); else glide.hide();
    }
  });
  const register = useCallback((id: number, element: HTMLElement | null) => {
    glides.current.get(id)?.stop();
    if (element) glides.current.set(id, createGlide(element, () => reducedNow.current));
    else glides.current.delete(id);
  }, []);
  useEffect(() => peerPresences.subscribe(() => update()), []);
  useEffect(() => { update(); });
  return register;
}
