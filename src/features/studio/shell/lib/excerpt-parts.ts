import { foldCommandText } from "@/lib/fold-command-text";

const LEAD = 14;

export function excerptParts(text: string, words: string): { text: string; hit: boolean }[] {
  const letters = [...text];
  const folded = letters.map(foldCommandText);
  const at = words ? folded.join("").indexOf(words) : -1;
  if (at < 0) return [{ text, hit: false }];
  let seen = 0;
  let from = 0;
  while (seen < at) { seen += folded[from].length; from += 1; }
  let to = from;
  while (seen < at + words.length) { seen += folded[to].length; to += 1; }
  const part = (start: number, end: number | undefined, hit: boolean) => ({ text: letters.slice(start, end).join(""), hit });
  const lead = from > LEAD ? { text: `… ${letters.slice(from - LEAD + 2, from).join("").trimStart()}`, hit: false } : part(0, from, false);
  return [lead, part(from, to, true), part(to, undefined, false)].filter((piece) => piece.text);
}
