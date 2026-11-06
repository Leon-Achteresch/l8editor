const PREFIX = "l8editor:verified-profile:";

export function hasOfflineAccess(userId: string) {
  try { return localStorage.getItem(`${PREFIX}${userId}`) === "1"; }
  catch { return false; }
}

export function rememberOfflineAccess(userId: string, allowed: boolean) {
  try {
    if (allowed) localStorage.setItem(`${PREFIX}${userId}`, "1");
    else localStorage.removeItem(`${PREFIX}${userId}`);
  } catch { /* Offline startup remains unavailable when local storage is unavailable. */ }
}
