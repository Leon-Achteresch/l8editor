import type { NoteRange } from "../types/studio-notes";

export function noteTime(seconds: number) {
  const tenths = Math.round(Math.max(0, seconds) * 10);
  const minutes = Math.floor(tenths / 600);
  return `${minutes}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")},${tenths % 10}`;
}

export function noteSpan({ from, to }: NoteRange) {
  return to === null ? noteTime(from) : `${noteTime(from)} – ${noteTime(to)}`;
}

export function orderedRange(first: number, second: number): NoteRange {
  return first === second ? { from: first, to: null } : { from: Math.min(first, second), to: Math.max(first, second) };
}
