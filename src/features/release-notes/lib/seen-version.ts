import { STABLE_VERSION } from "./release-notes-schema";

const SEEN_VERSION_KEY = "l8editor:seen-version";
const LAST_VERSION_WITHOUT_KEY = "1.5.0";
const APP_KEY_PREFIXES = ["l8editor:", "l8."];

export function readSeenVersion(): string | null {
  try {
    const seen = localStorage.getItem(SEEN_VERSION_KEY);
    if (seen && STABLE_VERSION.test(seen)) return seen;
    const usedBefore = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).some((key) => APP_KEY_PREFIXES.some((prefix) => key?.startsWith(prefix)));
    return usedBefore ? LAST_VERSION_WITHOUT_KEY : null;
  } catch {
    return null;
  }
}

export function storeSeenVersion(version: string): void {
  try {
    localStorage.setItem(SEEN_VERSION_KEY, version);
  } catch {
    console.warn("Die gesehene Version konnte nicht gespeichert werden.");
  }
}
