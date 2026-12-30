import type { DiffLine } from "../types/studio-skill-props";

const MOST_CELLS = 4_000_000;
const AROUND = 2;

function lengths(before: string[], after: string[]) {
  const width = after.length + 1;
  const table = new Uint32Array((before.length + 1) * width);
  for (let row = before.length - 1; row >= 0; row -= 1) {
    for (let column = after.length - 1; column >= 0; column -= 1) {
      const here = row * width + column;
      table[here] = before[row] === after[column] ? table[here + width + 1] + 1 : Math.max(table[here + width], table[here + 1]);
    }
  }
  return { table, width };
}

function allLines(before: string[], after: string[]): DiffLine[] {
  if (before.length * after.length > MOST_CELLS) return [...before.map((text): DiffLine => ({ kind: "removed", text })), ...after.map((text): DiffLine => ({ kind: "added", text }))];
  const { table, width } = lengths(before, after);
  const lines: DiffLine[] = [];
  let row = 0;
  let column = 0;
  while (row < before.length || column < after.length) {
    if (row < before.length && column < after.length && before[row] === after[column]) { lines.push({ kind: "same", text: before[row] }); row += 1; column += 1; }
    else if (column >= after.length || (row < before.length && table[(row + 1) * width + column] >= table[row * width + column + 1])) { lines.push({ kind: "removed", text: before[row] }); row += 1; }
    else { lines.push({ kind: "added", text: after[column] }); column += 1; }
  }
  return lines;
}

export function lineDiff(before: string, after: string): DiffLine[] {
  const lines = allLines(before.split("\n"), after.split("\n"));
  const near = lines.map((_, index) => lines.slice(Math.max(0, index - AROUND), index + AROUND + 1).some((line) => line.kind !== "same"));
  return lines.flatMap((line, index): DiffLine[] => near[index] ? [line] : index === 0 || near[index - 1] ? [{ kind: "gap", text: "" }] : []);
}
