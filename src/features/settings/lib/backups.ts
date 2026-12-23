import { z } from "zod";
import { engineCall } from "@/editor/lib/engine";

export const backupListSchema = z.object({
  folder: z.string().nullable(),
  project: z.string().nullable(),
  items: z.array(z.object({ path: z.string(), savedAt: z.number(), bytes: z.number(), beforeSession: z.boolean() })),
});

export const BACKUPS_KEY = ["engine", "backups"] as const;

export async function loadBackups() {
  return backupListSchema.parse(await engineCall("l8.backups"));
}
