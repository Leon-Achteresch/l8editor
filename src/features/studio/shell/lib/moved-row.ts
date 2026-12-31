export function movedBeside(ids: string[], id: string, target: string, after: boolean): string[] {
  const rest = ids.filter((known) => known !== id);
  const index = rest.indexOf(target);
  return index < 0 ? ids : rest.toSpliced(index + (after ? 1 : 0), 0, id);
}

export function movedBy(ids: string[], id: string, by: 1 | -1): string[] {
  const target = ids[ids.indexOf(id) + by];
  return target === undefined ? ids : movedBeside(ids, id, target, by === 1);
}
