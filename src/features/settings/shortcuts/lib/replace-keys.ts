export function replaceKeys(current: readonly string[], index: number, keys: string) {
  const next = [...current];
  next[index] = keys;
  return [...new Set(next)];
}
