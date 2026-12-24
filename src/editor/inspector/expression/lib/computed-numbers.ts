import { z } from "zod";
import type { PropertyValue } from "../../types/properties";

const DIMENSIONS: Record<string, number> = { scalar: 1, vec2: 2, vec3: 3 };
const numbersSchema = z.union([z.number().finite().transform((value) => [value]), z.array(z.number().finite())]);

export function computedNumbers({ type, evaluated }: PropertyValue) {
  const dimensions = DIMENSIONS[type];
  if (!dimensions || evaluated === undefined) return null;
  const numbers = numbersSchema.safeParse(evaluated);
  return numbers.success && numbers.data.length >= dimensions ? numbers.data.slice(0, dimensions) : null;
}
