import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { AiProfile, AiProfileId } from "../types/ai-profile";
import type { ToolSupport } from "../types/tool-support";

const profileSchema = z.object({
  id: z.enum(["anthropic", "ollama", "lmstudio", "custom"]),
  label: z.string(),
  needsKey: z.boolean(),
  ready: z.boolean(),
  baseUrl: z.string().nullable(),
  defaultModel: z.string().nullable(),
});

const profilesSchema = z.array(profileSchema);

export async function loadProfiles(): Promise<AiProfile[]> {
  return profilesSchema.parse(await invoke<unknown>("ai_profiles"));
}

export async function loadModels(profile: AiProfileId): Promise<string[]> {
  return z.array(z.string()).parse(await invoke<unknown>("ai_models", { profile }));
}

export async function setCustomEndpoint(baseUrl: string, key: string | null): Promise<AiProfile[]> {
  return profilesSchema.parse(await invoke<unknown>("ai_custom_endpoint_set", { baseUrl, key }));
}

export async function deleteCustomEndpoint(): Promise<AiProfile[]> {
  return profilesSchema.parse(await invoke<unknown>("ai_custom_endpoint_delete"));
}

export async function loadToolSupport(profile: AiProfileId, model: string, recheck: boolean): Promise<ToolSupport> {
  return z.enum(["tools", "text", "rejected"]).parse(await invoke<unknown>("ai_model_tools", { profile, model, recheck }));
}
