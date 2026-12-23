import { z } from "zod";

const sheetSchema = z.object({
  mediaType: z.string(),
  data: z.string(),
  width: z.number(),
  height: z.number(),
  times: z.array(z.number()),
  caption: z.string(),
});

export const referenceVideoSchema = z.object({
  name: z.string(),
  width: z.number(),
  height: z.number(),
  duration: z.number(),
  start: z.number(),
  end: z.number(),
  still: z.boolean(),
  profile: z.string(),
  sheet: sheetSchema,
  detailedSheet: sheetSchema,
});
