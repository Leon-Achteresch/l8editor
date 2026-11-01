function splitKeys(combo: string): string[] {
  if (/\s/.test(combo)) return combo.split(/\s+/).filter(Boolean);
  if (combo.endsWith("++")) return [...combo.slice(0, -2).split("+").filter(Boolean), "+"];
  return combo.split("+").filter(Boolean);
}

export function shortcutKeys(hint: string): string[][] {
  return hint
    .split(" / ")
    .map((combo) => splitKeys(combo.trim()))
    .filter((keys) => keys.length > 0);
}
