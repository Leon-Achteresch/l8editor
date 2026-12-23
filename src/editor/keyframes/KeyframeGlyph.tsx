import { keyframeSide } from "./lib/keyframe-shape";
import type { KeyframeGlyphProps } from "./types/keyframe-glyph";

export function KeyframeGlyph({ incoming, outgoing }: KeyframeGlyphProps) {
  return <svg viewBox="0 0 10 10" fill="currentColor" data-in={incoming} data-out={outgoing}>
    <path d={keyframeSide(incoming)} />
    <path d={keyframeSide(outgoing)} transform="matrix(-1 0 0 1 10 0)" />
  </svg>;
}
