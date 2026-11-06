import { persistBrowserSettings } from "@/convex/sync/lib/browser-settings";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import type { LibraryPreferences } from "../types/effect-library";

const STORAGE_KEY = "l8editor:effect-library";
const RECENT_LIMIT = 12;
const preferencesSchema = z.object({ favorites: z.array(z.string()).max(2000), recent: z.array(z.string()).max(RECENT_LIMIT) });
const EMPTY_PREFERENCES: LibraryPreferences = { favorites: [], recent: [] };

function readPreferences(): LibraryPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_PREFERENCES;
    const parsed = preferencesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : EMPTY_PREFERENCES;
  } catch {
    return EMPTY_PREFERENCES;
  }
}

export function useLibraryPreferences() {
  const changedLocally = useRef(false);
  const [preferences, setPreferences] = useState(readPreferences);
  const [storageError, setStorageError] = useState<string | null>(null);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
      if (changedLocally.current) { persistBrowserSettings(); changedLocally.current = false; }
      setStorageError(null);
    } catch {
      setStorageError("Favoriten und Verlauf können gerade nicht gespeichert werden.");
    }
  }, [preferences]);
  useEffect(() => {
    const restore = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setPreferences(readPreferences());
    };
    window.addEventListener("storage", restore);
    return () => window.removeEventListener("storage", restore);
  }, []);
  function toggleFavorite(key: string) {
    changedLocally.current = true;
    setPreferences((current) => ({ ...current, favorites: current.favorites.includes(key) ? current.favorites.filter((item) => item !== key) : [...current.favorites, key] }));
  }
  function remember(key: string) {
    changedLocally.current = true;
    setPreferences((current) => ({ ...current, recent: [key, ...current.recent.filter((item) => item !== key)].slice(0, RECENT_LIMIT) }));
  }
  return { preferences, toggleFavorite, remember, storageError };
}
