import type { SequencePart, SequenceState } from "../types/motion";
import { clamp } from "./interpolate";

const DEFAULT_EDGE = 0.4;

export function sequence(parts: Record<string, number>, { edge = DEFAULT_EDGE, start = 0 }: { edge?: number; start?: number } = {}) {
  const names = Object.keys(parts);
  if (names.length === 0) throw new Error("motion.sequence braucht mindestens einen Teil, etwa { titel: 2, produkt: 3 }.");
  let end = start;
  const list: SequencePart[] = names.map((name) => {
    const from = end;
    if (!(parts[name] > 0)) throw new Error(`motion.sequence: "${name}" braucht eine Dauer in Sekunden über 0.`);
    end += parts[name];
    return { name, from, to: end };
  });
  const find = (name: string) => {
    const part = list.find((entry) => entry.name === name);
    if (!part) throw new Error(`motion.sequence: Den Teil "${name}" gibt es nicht. Vorhanden: ${names.join(", ")}.`);
    return part;
  };
  const at = (time: number): SequenceState => {
    const found = list.findIndex((part) => time < part.to);
    const index = found < 0 ? list.length - 1 : found;
    const current = list[index];
    const duration = current.to - current.from;
    return {
      name: current.name,
      index,
      duration,
      t: time - current.from,
      progress: clamp((time - current.from) / duration),
      enter: clamp((time - current.from) / edge),
      exit: clamp((current.to - time) / edge),
      is: (name) => find(name) === current,
      part: (name) => {
        const part = find(name);
        return { t: time - part.from, progress: clamp((time - part.from) / (part.to - part.from)), active: part === current };
      },
    };
  };
  return Object.assign(at, { parts: list, end });
}
