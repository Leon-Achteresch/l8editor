import { z } from "zod";
import type { MarqueeRect } from "../types/keyframe-marquee";

export const markerKeySchema = z.object({ layer: z.number(), prop: z.number(), time: z.number() });

export function marqueeRect(x1: number, y1: number, x2: number, y2: number): MarqueeRect {
  return { left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
}

export function keysInside(markers: Iterable<HTMLElement>, area: MarqueeRect) {
  const keys: z.infer<typeof markerKeySchema>[] = [];
  for (const marker of markers) {
    const bounds = marker.getBoundingClientRect();
    const x = bounds.left + bounds.width / 2;
    const y = bounds.top + bounds.height / 2;
    if (x < area.left || x > area.left + area.width || y < area.top || y > area.top + area.height) continue;
    keys.push(markerKeySchema.parse(JSON.parse(marker.dataset.key ?? "null")));
  }
  return keys;
}
