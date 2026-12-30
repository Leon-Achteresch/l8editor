import type { Chord } from "../types/synth";

const NOTES: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11, h: 11 };
const KEY = /^\s*([a-h])\s*(#|♯|b|♭|is|es|s)?\s*(m|moll|minor|dur|major)?\s*$/i;
const LOW = 55;
const HIGH = 76;
const VOICES = 4;

export function keyRoot(key: string): number {
  const found = KEY.exec(key);
  if (!found) throw new Error(`audio.music kennt die Tonart "${key}" nicht. Richtig ist etwa "C", "F#", "Bb" oder "Am".`);
  const sharp = found[2] ? (/#|♯|is/i.test(found[2]) ? 1 : -1) : 0;
  return (NOTES[found[1].toLowerCase()] + sharp + 12) % 12;
}

function candidates(chord: Chord): number[][] {
  const classes = [...new Set(chord.notes.map((note) => (chord.root + note) % 12))];
  const rounds: number[][] = [];
  for (let base = LOW; base < LOW + 12; base++) {
    if (!classes.includes(base % 12)) continue;
    const voicing = [base];
    for (let note = base + 1; voicing.length < VOICES && note <= HIGH + 6; note++) if (classes.includes(note % 12) && note - (voicing.at(-1) ?? 0) > 1) voicing.push(note);
    rounds.push(voicing);
  }
  return rounds;
}

export function leadVoices(chord: Chord, before: number[] | null): number[] {
  const middle = before ?? [60, 64, 67, 71];
  const distance = (voicing: number[]) => voicing.reduce((sum, note, index) => sum + Math.abs(note - (middle[index] ?? middle[middle.length - 1])), 0);
  return candidates(chord).reduce((best, voicing) => (distance(voicing) < distance(best) ? voicing : best));
}
