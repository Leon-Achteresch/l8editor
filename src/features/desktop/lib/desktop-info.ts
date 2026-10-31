import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";

export const desktopInfoSchema = z.object({
  version: z.string(), platform: z.string(), arch: z.string(), updatesConfigured: z.boolean(),
});

export async function readDesktopInfo() {
  if (!isTauri()) return null;
  return desktopInfoSchema.parse(await invoke<unknown>("desktop_info"));
}
