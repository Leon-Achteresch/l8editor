import { z } from "zod";

export const projectItemDetails = {
  label: z.string().optional(), parent: z.number().nullable().optional(),
  size: z.tuple([z.number(), z.number()]).optional(), duration: z.number().optional(), frameRate: z.number().optional(),
};
