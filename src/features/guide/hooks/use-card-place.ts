import { useLayoutEffect, useRef, useState } from "react";
import { placeCard } from "../lib/guide-placement";
import type { CardPlace, GuideRect } from "../types/guide-route";

export function useCardPlace(target: GuideRect | null) {
  const card = useRef<HTMLElement>(null);
  const [{ place, moved }, setPlace] = useState<{ place: CardPlace | null; moved: boolean }>({ place: null, moved: false });
  useLayoutEffect(() => {
    if (!card.current) return;
    const { offsetWidth: width, offsetHeight: height } = card.current;
    const next = placeCard(target, { width, height }, { width: window.innerWidth, height: window.innerHeight });
    if (Math.abs(next.x - (place?.x ?? Infinity)) > 0.5 || Math.abs(next.y - (place?.y ?? Infinity)) > 0.5) setPlace({ place: next, moved: place !== null });
  });
  return { card, place, moved };
}
