import { z } from "zod";
import type { Guide, GuideGoal } from "../types/guide";
import { guideAnchorSchema } from "./guide-anchors";

const property = z.enum(["text", "position", "scale", "rotation", "opacity"]);
const value = z.union([z.number().finite().transform((single) => [single]), z.array(z.number().finite()).min(1).max(3)]);
const optionalNumber = z.number().finite().nullish().transform((number) => number ?? undefined);

const goalSchema: z.ZodType<GuideGoal, unknown> = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("comp"), width: optionalNumber, height: optionalNumber, duration: optionalNumber }),
  z.object({ kind: z.literal("addLayer"), layer: z.enum(["text", "solid", "shape", "media"]) }),
  z.object({ kind: z.literal("select") }),
  z.object({ kind: z.literal("time"), at: z.number().finite() }),
  z.object({ kind: z.literal("value"), property, value }),
  z.object({ kind: z.literal("keyframe"), property, at: z.number().finite(), value }),
  z.object({ kind: z.literal("preset"), preset: z.enum(["fade", "rise", "slide", "pop"]), direction: z.enum(["in", "out"]) }),
  z.object({ kind: z.literal("text"), text: z.string().nullish().transform((text) => text ?? undefined) }),
  z.object({ kind: z.literal("effect"), effect: z.string() }),
  z.object({ kind: z.literal("timing"), start: optionalNumber, end: optionalNumber }),
  z.object({ kind: z.literal("play") }),
  z.object({ kind: z.literal("open"), anchor: guideAnchorSchema }),
  z.object({ kind: z.literal("export") }),
]);

const guideSchema: z.ZodType<Guide, unknown> = z.object({
  title: z.string().trim().min(1),
  layer: z.union([z.string(), z.number()]).nullish().transform((layer) => layer ?? undefined),
  steps: z.array(z.object({ text: z.string().trim().min(1), anchor: guideAnchorSchema, done: goalSchema })).min(1),
});

export function parseGuide(input: unknown): Guide | null {
  const result = guideSchema.safeParse(input);
  return result.success ? result.data : null;
}
