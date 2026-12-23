import { createLiveValue } from "@/editor/playback/lib/live-value";
import type { Participant, PeerMarks, PeerPresences, Presence } from "../types/collab";

export const peerPresences = createLiveValue<PeerPresences>(new Map());

export function mergeSeen(current: PeerPresences, seen: readonly { id: number; presence: Presence | null }[]): PeerPresences {
  if (!seen.length) return current;
  const next = new Map(current);
  for (const { id, presence } of seen) {
    if (presence) next.set(id, presence); else next.delete(id);
  }
  return next;
}

export function onlyConnected(current: PeerPresences, people: readonly Participant[]): PeerPresences {
  const connected = new Set(people.filter((person) => person.connected).map((person) => person.id));
  const kept = [...current].filter(([id]) => connected.has(id));
  return kept.length === current.size ? current : new Map(kept);
}

export function selectionMarks(presences: PeerPresences, people: readonly Participant[]): PeerMarks {
  const marks: Record<number, number> = {};
  for (const person of people) {
    for (const layer of presences.get(person.id)?.layers ?? []) marks[layer] ??= person.color;
  }
  return marks;
}

export function sameMarks(a: PeerMarks, b: PeerMarks) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[Number(key)] === b[Number(key)]);
}
