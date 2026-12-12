import type { AiProfileId } from "../types/ai-profile";

const STORAGE_PREFIX = "l8editor:ai-model:";

export function readModelChoice(profile: AiProfileId): string | null {
  try { return localStorage.getItem(`${STORAGE_PREFIX}${profile}`); }
  catch { return null; }
}

export function storeModelChoice(profile: AiProfileId, model: string) {
  try { localStorage.setItem(`${STORAGE_PREFIX}${profile}`, model); }
  catch { return; }
}

export function pickModel(models: string[], stored: string | null, fallback: string | null): string | null {
  if (stored && models.includes(stored)) return stored;
  return fallback ?? models[0] ?? null;
}
