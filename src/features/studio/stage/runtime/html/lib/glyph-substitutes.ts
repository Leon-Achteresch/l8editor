const EXTENSION = 7;

type Visit = (from: number, to: number[], needs: number[]) => void;

function coverage(view: DataView, at: number): number[] {
  const count = view.getUint16(at + 2);
  if (view.getUint16(at) === 1) return Array.from({ length: count }, (_, index) => view.getUint16(at + 4 + index * 2));
  return Array.from({ length: count }, (_, index) => at + 4 + index * 6).flatMap((range) => {
    const [first, last] = [view.getUint16(range), view.getUint16(range + 2)];
    return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
  });
}

const list = (view: DataView, at: number) => Array.from({ length: view.getUint16(at) }, (_, index) => view.getUint16(at + 2 + index * 2));

function readSubtable(view: DataView, type: number, at: number, visit: Visit): void {
  if (type === EXTENSION) return readSubtable(view, view.getUint16(at + 2), at + view.getUint32(at + 4), visit);
  const format = view.getUint16(at);
  if (type === 1) {
    coverage(view, at + view.getUint16(at + 2)).forEach((glyph, index) => {
      visit(glyph, [format === 1 ? (glyph + view.getInt16(at + 4)) & 0xffff : view.getUint16(at + 6 + index * 2)], []);
    });
  } else if (type === 2 || type === 3) {
    coverage(view, at + view.getUint16(at + 2)).forEach((glyph, index) => visit(glyph, list(view, at + view.getUint16(at + 6 + index * 2)), []));
  } else if (type === 4) {
    coverage(view, at + view.getUint16(at + 2)).forEach((glyph, index) => {
      const set = at + view.getUint16(at + 6 + index * 2);
      list(view, set).forEach((offset) => {
        const ligature = set + offset;
        const needs = Array.from({ length: view.getUint16(ligature + 2) - 1 }, (_, part) => view.getUint16(ligature + 4 + part * 2));
        visit(glyph, [view.getUint16(ligature)], needs);
      });
    });
  }
  return undefined;
}

export function withSubstitutes(gsub: Uint8Array | undefined, glyphs: Iterable<number>): Set<number> {
  const known = new Set(glyphs);
  if (!gsub) return known;
  const view = new DataView(gsub.buffer, gsub.byteOffset, gsub.byteLength);
  const lookups = view.getUint16(8);
  const rules: { from: number; to: number[]; needs: number[] }[] = [];
  list(view, lookups).forEach((offset) => {
    const lookup = lookups + offset;
    const type = view.getUint16(lookup);
    list(view, lookup + 4).forEach((subtable) => readSubtable(view, type, lookup + subtable, (from, to, needs) => rules.push({ from, to, needs })));
  });
  let grew = true;
  while (grew) {
    const before = known.size;
    for (const { from, to, needs } of rules) if (known.has(from) && needs.every((glyph) => known.has(glyph))) to.forEach((glyph) => known.add(glyph));
    grew = known.size > before;
  }
  return known;
}
