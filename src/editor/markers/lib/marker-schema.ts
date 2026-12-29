import { z } from "zod";

export const compMarkerSchema = z.object({
  index: z.number().int().nonnegative(), time: z.number(), duration: z.number().nonnegative(), comment: z.string(), label: z.string(),
});
