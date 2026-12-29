import { z } from "zod";

export const transitionKindSchema = z.enum(["dissolve", "dipBlack", "dipWhite", "wipe", "push", "slide", "zoom", "blur"]);
export const transitionDirectionSchema = z.enum(["right", "left", "up", "down"]);
export const fadeCurveSchema = z.enum(["linear", "smooth", "exponential"]);

const seconds = z.number().finite().nonnegative();
export const clipEdgeSchema = z.object({
  kind: transitionKindSchema.optional(),
  direction: transitionDirectionSchema.optional(),
  curve: fadeCurveSchema,
  duration: seconds,
  effective: seconds,
  partner: z.number().int().positive().nullable(),
  window: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  limits: z.tuple([seconds, seconds]).optional(),
  partnerLocked: z.boolean().optional(),
  repeatsFrames: z.boolean().optional(),
});
export const clipEdgesSchema = z.object({ start: clipEdgeSchema.optional(), end: clipEdgeSchema.optional() });

export const clipTransitionDetails = {
  transitions: clipEdgesSchema.nullable().optional(),
  audioTransitions: clipEdgesSchema.nullable().optional(),
};
