import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { deleteAnthropicKey, loadAnthropicKey, storeAnthropicKey } from "../lib/ai-keys";
import type { AiKeyStatus } from "../types/ai-key-status";

const KEYCHAIN_FAILURE = "Der System-Schlüsselbund ist nicht verfügbar.";
const MISSING: AiKeyStatus = { set: false, last4: null };

export function useAnthropicKey() {
  const [status, setStatus] = useState<AiKeyStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    loadAnthropicKey().then(
      (loaded) => { if (active) setStatus(loaded); },
      (cause: unknown) => { if (active) { setStatus(MISSING); setError(errorMessage(cause, KEYCHAIN_FAILURE)); } },
    );
    return () => { active = false; };
  }, []);
  const update = async (change: () => Promise<AiKeyStatus>) => {
    setError(null);
    try { setStatus(await change()); return null; }
    catch (cause) {
      const message = errorMessage(cause, KEYCHAIN_FAILURE);
      setError(message);
      return message;
    }
  };
  const save = (key: string) => update(() => storeAnthropicKey(key));
  const clear = () => update(deleteAnthropicKey);
  return { status, error, save, clear };
}
