export const MAC = /Mac/.test(navigator.platform);
export const MOD_KEY = MAC ? { metaKey: true } : { ctrlKey: true };

const OWNED_PATH = /^(?:\/tmp|[A-Z]:\/.+\/Temp)\/l8-qa-/i;

export const UNWRITABLE_FOLDER = /Win/.test(navigator.platform) ? "C:/l8-qa|gesperrt" : "/dev/null/l8-qa";

export function isOwnedPath(path) {
  return OWNED_PATH.test(path ?? "");
}
