const OPENING_KEY = "l8.opening-project";
const SETTLED_AFTER_MS = 30_000;

export async function openRemembered(path: string, open: () => unknown) {
  localStorage.setItem(OPENING_KEY, path);
  try {
    await open();
  } finally {
    window.setTimeout(() => localStorage.removeItem(OPENING_KEY), SETTLED_AFTER_MS);
  }
}

export function takeUnfinishedOpening() {
  const path = localStorage.getItem(OPENING_KEY);
  localStorage.removeItem(OPENING_KEY);
  return path;
}
