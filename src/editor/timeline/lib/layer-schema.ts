import { z } from "zod";

export const timelineLayerDetails = {
  index: z.number().optional(), label: z.string().optional(),
  parent: z.number().nullable().optional(), blendMode: z.string().optional(),
  trackMatte: z.object({ layer: z.number(), kind: z.string() }).nullable().optional(),
  switches: z.object({
    video: z.boolean(), audio: z.boolean(), solo: z.boolean(), locked: z.boolean(),
    shy: z.boolean(), collapse: z.boolean(), quality: z.string(), effects: z.boolean(),
    frame_blend: z.string(), motion_blur: z.boolean(), adjustment: z.boolean(), three_d: z.boolean(),
  }).partial().optional(),
};
