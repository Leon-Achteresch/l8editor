const STORAGE_KEY = "l8editor:collab-name";
export const NAME_LIMIT = 40;

export function readName() {
  try { return (localStorage.getItem(STORAGE_KEY) ?? "").slice(0, NAME_LIMIT); } catch { return ""; }
}

export function saveName(name: string) {
  try { localStorage.setItem(STORAGE_KEY, name); } catch { return; }
}
