import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import type { AiKeyStatus } from "../types/ai-key-status";

const PROVIDER = "anthropic";
const LEGACY_STORAGE_KEY = "l8editor:anthropic-key";
const DESKTOP_ONLY = "Diese Funktion ist in der Desktop-App verfügbar.";

const statusSchema = z.object({ set: z.boolean(), last4: z.string().nullable() });

function requireDesktop() {
  if (!isTauri()) throw new Error(DESKTOP_ONLY);
}

function readLegacyKey() {
  try { return localStorage.getItem(LEGACY_STORAGE_KEY)?.trim() || null; }
  catch { return null; }
}

export async function storeAnthropicKey(key: string): Promise<AiKeyStatus> {
  requireDesktop();
  return statusSchema.parse(await invoke<unknown>("ai_key_set", { provider: PROVIDER, key }));
}

export async function deleteAnthropicKey(): Promise<AiKeyStatus> {
  requireDesktop();
  return statusSchema.parse(await invoke<unknown>("ai_key_delete", { provider: PROVIDER }));
}

export async function migrateLegacyAnthropicKey(): Promise<void> {
  const legacy = readLegacyKey();
  if (!legacy) return;
  try { await storeAnthropicKey(legacy); }
  finally { localStorage.removeItem(LEGACY_STORAGE_KEY); }
}

export async function loadAnthropicKey(): Promise<AiKeyStatus> {
  requireDesktop();
  await migrateLegacyAnthropicKey();
  return statusSchema.parse(await invoke<unknown>("ai_key_status", { provider: PROVIDER }));
}
