import { z } from "zod";

export const guideLineSchema = z.object({ vertical: z.boolean(), position: z.number().finite(), percent: z.boolean().default(false) }).strict();
