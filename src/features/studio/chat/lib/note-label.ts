import type { StudioNote } from "../../types/studio-context";

function clock(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")},${tenths % 10}`;
}

export function noteTime({ from, to }: StudioNote) {
  return to === null ? clock(from) : `${clock(from)}–${clock(to)}`;
}

export function noteChip(note: StudioNote) {
  return note.text.trim() ? `${noteTime(note)} ${note.text.trim()}` : noteTime(note);
}
