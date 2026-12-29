import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { engineCall } from "../../lib/engine";

const ease = z.enum(["linear", "soft", "snappy", "overshoot", "bounce", "elastic"]);

export const motionPresetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  description: z.string(),
  keywords: z.array(z.string()),
  mode: z.enum(["in", "out", "accent", "loop", "span", "look"]),
  applies: z.enum(["any", "text", "shape", "picture", "graphic", "comp"]),
  duration: z.number().positive().nullable(),
  ease: ease.nullable(),
  eases: z.array(ease),
  directions: z.array(z.enum(["left", "right", "up", "down"])),
  stagger: z.number().nullable(),
  unit: z.enum(["character", "word", "line"]).nullable(),
  order: z.enum(["forward", "backward", "random"]).nullable(),
  strength: z.boolean(),
  parallax: z.boolean(),
});

export const motionStateSchema = z.object({
  preset: z.string(),
  layers: z.array(z.number()),
  notes: z.array(z.string()),
  start: z.number(),
}).nullable();

export const motionPresetsQueryOptions = queryOptions({
  queryKey: ["engine", "motionPresets"],
  queryFn: async () => z.array(motionPresetSchema).parse(await engineCall("motion.presets")),
  staleTime: Infinity,
  retry: false,
});

export async function readMotionState() {
  return motionStateSchema.parse(await engineCall("motion.state"));
}
