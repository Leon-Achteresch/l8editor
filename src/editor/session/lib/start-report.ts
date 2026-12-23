import { z } from "zod";
import { engineCall } from "../../lib/engine";

export const startReportSchema = z.object({
  damaged: z.boolean(),
  crashed: z.string().nullable(),
  recovery: z.object({ project: z.string().nullable(), path: z.string(), savedAt: z.number() }).nullable(),
});

export async function loadStartReport() {
  return startReportSchema.parse(await engineCall("l8.startReport"));
}

export async function finishStartReport() {
  await engineCall("l8.startReport", { done: true });
}
