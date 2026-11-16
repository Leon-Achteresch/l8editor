const STORAGE_KEY = "l8editor:canva-session";

export function readCanvaSessionKey() {
  const existing = localStorage.getItem(STORAGE_KEY);
  if (existing && /^[a-f0-9]{64}$/.test(existing)) return existing;
  const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(STORAGE_KEY, key);
  return key;
}
