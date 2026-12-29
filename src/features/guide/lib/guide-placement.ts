import type { CardPlace, GuideHop, GuideRect } from "../types/guide-route";

const GAP = 16;
const MARGIN = 12;
const EDGE = 32;

export function scrollEdge({ x, y, width, height }: GuideRect, direction: GuideHop["direction"]): GuideRect {
  if (direction === "up") return { x, y, width, height: EDGE };
  if (direction === "left") return { x, y, width: EDGE, height };
  if (direction === "right") return { x: x + width - EDGE, y, width: EDGE, height };
  return { x, y: y + height - EDGE, width, height: EDGE };
}

function clamp(value: number, size: number, limit: number) {
  return Math.max(MARGIN, Math.min(value, limit - size - MARGIN));
}

export function around(rects: GuideRect[]): GuideRect | null {
  if (!rects.length) return null;
  const x = Math.min(...rects.map((rect) => rect.x));
  const y = Math.min(...rects.map((rect) => rect.y));
  return {
    x, y,
    width: Math.max(...rects.map((rect) => rect.x + rect.width)) - x,
    height: Math.max(...rects.map((rect) => rect.y + rect.height)) - y,
  };
}

function overlaps(place: CardPlace, card: { width: number; height: number }, rect: GuideRect) {
  return place.x < rect.x + rect.width && place.x + card.width > rect.x && place.y < rect.y + rect.height && place.y + card.height > rect.y;
}

export function placeCard(target: GuideRect | null, card: { width: number; height: number }, view: { width: number; height: number }): CardPlace {
  if (!target) return { x: clamp((view.width - card.width) / 2, card.width, view.width), y: clamp(view.height, card.height, view.height) };
  const centerX = target.x + target.width / 2 - card.width / 2;
  const centerY = target.y + target.height / 2 - card.height / 2;
  const candidates = [
    { x: centerX, y: target.y + target.height + GAP },
    { x: centerX, y: target.y - card.height - GAP },
    { x: target.x - card.width - GAP, y: centerY },
    { x: target.x + target.width + GAP, y: centerY },
  ].map(({ x, y }) => ({ x: clamp(x, card.width, view.width), y: clamp(y, card.height, view.height) }));
  return candidates.find((place) => !overlaps(place, card, target))
    ?? { x: clamp(view.width, card.width, view.width), y: clamp(view.height, card.height, view.height) };
}
