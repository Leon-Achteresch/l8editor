import { describe, expect, it } from "vitest";
import type { Participant, PeerPresences, Presence } from "../types/collab";
import { mergeSeen, onlyConnected, sameMarks, selectionMarks } from "./peer-presence";

const seen = (layers: number[] = []): Presence => ({ comp: 1, time: 0, layers, pointer: null });
const person = (id: number, connected = true): Participant => ({ id, name: `P${id}`, color: id, role: "edit", connected, left: false });

describe("peer presence", () => {
  it("adds, replaces and removes people without touching the rest", () => {
    const start: PeerPresences = new Map([[1, seen()], [2, seen([5])]]);
    const next = mergeSeen(start, [{ id: 1, presence: null }, { id: 3, presence: seen([7]) }]);
    expect([...next.keys()]).toEqual([2, 3]);
    expect(next.get(2)).toBe(start.get(2));
    expect(mergeSeen(start, [])).toBe(start);
  });

  it("forgets everyone who is no longer connected", () => {
    const start: PeerPresences = new Map([[1, seen()], [2, seen()]]);
    expect([...onlyConnected(start, [person(1), person(2, false)]).keys()]).toEqual([1]);
    expect(onlyConnected(start, [person(1), person(2)])).toBe(start);
  });

  it("marks a layer in the color of the first person who selected it", () => {
    const presences: PeerPresences = new Map([[1, seen([10, 11])], [2, seen([11, 12])]]);
    const marks = selectionMarks(presences, [person(1), person(2)]);
    expect(marks).toEqual({ 10: 1, 11: 1, 12: 2 });
    expect(sameMarks(marks, { ...marks })).toBe(true);
    expect(sameMarks(marks, { 10: 1, 11: 1 })).toBe(false);
    expect(sameMarks(marks, { 10: 1, 11: 2, 12: 2 })).toBe(false);
  });
});
