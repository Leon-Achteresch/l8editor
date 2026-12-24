import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { AiProfile, AiProfileId } from "../types/ai-profile";
import type { AiCliStatus } from "../types/ai-cli-status";
import type { ToolSupport } from "../types/tool-support";

const LOCAL_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1", "[::1]"]);
const CLOUD_MODEL = /[:-]cloud$/i;
const CLI_PROFILES: ReadonlySet<AiProfileId> = new Set(["codex", "claude"]);

const profileSchema = z.object({
  id: z.enum(["codex", "claude", "anthropic", "ollama", "lmstudio", "custom"]),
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

export function runsLocally(profile: AiProfile, model = "") {
  if (profile.id !== "lmstudio" && CLOUD_MODEL.test(model)) return false;
  try { return LOCAL_HOSTS.has(new URL(profile.baseUrl ?? "").hostname); }
  catch { return false; }
}

export function isCliProfile(profile: AiProfileId | null) {
  return profile !== null && CLI_PROFILES.has(profile);
}

export async function loadCliStatus(profile: AiProfileId): Promise<AiCliStatus> {
  return z.object({ ready: z.boolean(), hint: z.string().nullable(), command: z.string().nullable() }).parse(await invoke<unknown>("ai_cli_status", { profile }));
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
