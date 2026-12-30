import type { Easing } from "../types/motion";

const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const NUMBER = /-?\d+(?:\.\d+)?/g;

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const lerp = (from: number, to: number, progress: number) => from + (to - from) * progress;

function channels(color: string): number[] {
  const digits = color.length === 4 ? [...color.slice(1)].map((digit) => digit + digit).join("") : color.slice(1);
  return [0, 2, 4].map((start) => Number.parseInt(digits.slice(start, start + 2), 16));
}

function mixColors(from: string, to: string, progress: number): string {
  const target = channels(to);
  const mixed = channels(from).map((channel, index) => Math.round(clamp(lerp(channel, target[index], progress), 0, 255)));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function mixText(from: string, to: string, progress: number): string {
  const targets = to.match(NUMBER) ?? [];
  let index = 0;
  return from.replace(NUMBER, (value) => String(lerp(Number(value), Number(targets[index++] ?? value), progress)));
}

export function mix<T>(from: T, to: T, progress: number): T {
  if (typeof from === "number") return lerp(from, to as number, progress) as T;
  if (Array.isArray(from)) return from.map((value, index) => mix(value, (to as unknown[])[index], progress)) as T;
  const [start, end] = [String(from), String(to)];
  return (HEX_COLOR.test(start) && HEX_COLOR.test(end) ? mixColors(start, end, progress) : mixText(start, end, progress)) as T;
}

export function interpolate<T extends number | readonly number[] | string>(
  time: number,
  input: readonly number[],
  output: readonly T[],
  easing: Easing | readonly Easing[] = (x) => x,
): T {
  if (input.length < 2 || input.length !== output.length) {
    throw new Error(`motion.interpolate braucht gleich viele Zeiten und Werte, mindestens zwei. Bekommen: ${input.length} Zeiten, ${output.length} Werte.`);
  }
  const unordered = input.findIndex((value, index) => index > 0 && value < input[index - 1]);
  if (unordered > 0) throw new Error(`motion.interpolate: Die Zeiten müssen aufsteigen, aber ${input[unordered]} folgt auf ${input[unordered - 1]}.`);
  const last = input.length - 1;
  if (time <= input[0]) return output[0];
  if (time >= input[last]) return output[last];
  const part = input.findIndex((value, index) => index < last && time < input[index + 1] && time >= value);
  const progress = (time - input[part]) / (input[part + 1] - input[part]);
  const curve = typeof easing === "function" ? easing : (easing[part] ?? easing[easing.length - 1]);
  return mix(output[part], output[part + 1], curve(progress));
}
