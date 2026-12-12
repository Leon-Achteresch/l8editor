import { z } from "zod";

export const projectItemDetails = {
  usageCount: z.number().int().nonnegative().safe().optional(),
  label: z.string().optional(), parent: z.number().nullable().optional(),
  size: z.tuple([z.number(), z.number()]).optional(), duration: z.number().optional(), frameRate: z.number().optional(),
  proxy: z.object({ enabled: z.boolean() }).optional(),
};
