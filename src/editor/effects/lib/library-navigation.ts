import type { LibraryNavigationKey } from "../types/library-navigation";

const NAVIGATION_KEYS: readonly LibraryNavigationKey[] = ["ArrowDown", "ArrowUp", "Home", "End"];

export function isLibraryNavigationKey(key: string): key is LibraryNavigationKey {
  return NAVIGATION_KEYS.some((item) => item === key);
}

export function nextLibraryIndex(current: number, count: number, key: LibraryNavigationKey): number {
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (current < 0) return key === "ArrowDown" ? 0 : count - 1;
  return Math.min(count - 1, Math.max(0, current + (key === "ArrowDown" ? 1 : -1)));
}
