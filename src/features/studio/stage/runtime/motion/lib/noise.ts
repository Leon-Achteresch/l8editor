import { lerp } from "./interpolate";

const smooth = (value: number) => value * value * (3 - 2 * value);

export function random(seed: number | string): number {
  let hash = 2166136261;
  for (const character of String(seed)) hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

export function between(seed: number | string, low: number, high: number): number {
  return lerp(low, high, random(seed));
}

export function noise(x: number, y = 0, seed: number | string = 0): number {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const corner = (dx: number, dy: number) => random(`${column + dx},${row + dy},${seed}`) * 2 - 1;
  const across = smooth(x - column);
  return lerp(lerp(corner(0, 0), corner(1, 0), across), lerp(corner(0, 1), corner(1, 1), across), smooth(y - row));
}
