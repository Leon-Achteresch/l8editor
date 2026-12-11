import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { AiProfile, AiProfileId } from "../types/ai-profile";

const profileSchema = z.object({
  id: z.enum(["anthropic", "ollama", "lmstudio", "custom"]),
  label: z.string(),
  needsKey: z.boolean(),
  ready: z.boolean(),
  defaultModel: z.string().nullable(),
});

export async function loadProfiles(): Promise<AiProfile[]> {
  return z.array(profileSchema).parse(await invoke<unknown>("ai_profiles"));
}

export async function loadModels(profile: AiProfileId): Promise<string[]> {
  return z.array(z.string()).parse(await invoke<unknown>("ai_models", { profile }));
}
