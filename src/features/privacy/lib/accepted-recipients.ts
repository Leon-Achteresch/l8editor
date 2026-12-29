import { z } from "zod";

const STORAGE_KEY = "l8editor:ai-notices";
const acceptedSchema = z.array(z.string()).catch([]);

export function readAccepted() {
  try { return acceptedSchema.parse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]")); }
  catch { return []; }
}

export function storeAccepted(keys: string[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(keys)); }
  catch { return; }
}
