import { z } from "zod";

export const lottieExportResultSchema = z.object({
  path: z.string().min(1),
  bytes: z.number().int().nonnegative().safe(),
  warnings: z.array(z.string()),
});
