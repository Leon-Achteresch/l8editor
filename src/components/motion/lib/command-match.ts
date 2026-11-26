import { foldCommandText } from "@/lib/fold-command-text";

function sourceOffsets(label: string) {
  const offsets: Array<[number, number]> = [];
  // An expanded letter and any combining accents belong to one visible character.
  for (const match of label.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    const range: [number, number] = [match.index, match.index + match[0].length];
    const length = foldCommandText(match[0]).length;
    for (let i = 0; i < length; i++) offsets.push(range);
  }
  return offsets;
}

export function commandMatchRanges(label: string, query: string): Array<[number, number]> {
  const tokens = foldCommandText(query).match(/\S+/g);
  if (!tokens) return [];
  const text = foldCommandText(label);
  const ranges = tokens
    .map((token): [number, number] | null => {
      const start = text.indexOf(token);
      return start < 0 ? null : [start, start + token.length];
    })
    .filter((range) => range !== null)
    .sort((left, right) => left[0] - right[0]);
  if (!ranges.length) return [];
  const offsets = /[^\x00-\x7F]/.test(label) ? sourceOffsets(label) : null;
  const merged: Array<[number, number]> = [];
  for (const [from, to] of ranges) {
    const start = offsets ? offsets[from][0] : from;
    const end = offsets ? offsets[to - 1][1] : to;
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}
