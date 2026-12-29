import { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { deleteCustomEndpoint, setCustomEndpoint } from "../lib/ai-profiles";
import type { AiProfile } from "../types/ai-profile";

const KEYCHAIN_FAILURE = "Der System-Schlüsselbund ist nicht verfügbar.";

export function useCustomEndpoint(onProfiles: (profiles: AiProfile[]) => void) {
  const [error, setError] = useState<string | null>(null);
  const update = async (change: () => Promise<AiProfile[]>) => {
    setError(null);
    try { onProfiles(await change()); return null; }
    catch (cause) {
      const message = errorMessage(cause, KEYCHAIN_FAILURE);
      setError(message);
      return message;
    }
  };
  const save = (baseUrl: string, key: string) => update(() => setCustomEndpoint(baseUrl, key.trim() || null));
  const remove = () => update(deleteCustomEndpoint);
  return { error, save, remove, dismissError: () => setError(null) };
}
