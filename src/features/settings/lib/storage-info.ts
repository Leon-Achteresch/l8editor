import { z } from "zod";
import { engineCall } from "@/editor/lib/engine";

const bytes = z.number().nonnegative().nullable().default(null);

export const storageInfoSchema = z.object({
  disk: z.object({ folder: z.string().nullish(), bytes: z.number().nonnegative(), limitBytes: bytes, unavailable: z.boolean() }),
  memory: z.object({ totalBytes: bytes, availableBytes: bytes, cacheBytes: z.number().nonnegative(), capped: z.boolean(), reduced: z.boolean() }),
});

export const STORAGE_INFO_KEY = ["engine", "storage"] as const;

export async function loadStorageInfo() {
  return storageInfoSchema.parse(await engineCall("l8.storage"));
}

export async function clearCaches() {
  return storageInfoSchema.parse(await engineCall("l8.clearCaches"));
}
