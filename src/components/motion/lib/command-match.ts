export function commandMatchRanges(label: string, query: string): Array<[number, number]> {
  const text = label.toLocaleLowerCase();
  const ranges = query
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((token): [number, number] | null => {
      const start = text.indexOf(token);
      return start < 0 ? null : [start, start + token.length];
    })
    .filter((range) => range !== null)
    .sort((left, right) => left[0] - right[0]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of ranges) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}
