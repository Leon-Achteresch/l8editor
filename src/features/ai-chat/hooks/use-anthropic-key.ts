import { useState } from "react";

const STORAGE_KEY = "l8editor:anthropic-key";

function readKey() {
  try { return localStorage.getItem(STORAGE_KEY) ?? ""; }
  catch { return ""; }
}

export function useAnthropicKey() {
  const [apiKey, setApiKey] = useState(readKey);
  const save = (key: string) => {
    try { localStorage.setItem(STORAGE_KEY, key); } catch { return; }
    setApiKey(key);
  };
  const clear = () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { return; }
    setApiKey("");
  };
  return { apiKey, save, clear };
}
