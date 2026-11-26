import { useEffect, useState } from "react";
import { parseRecentProjects, RECENT_PROJECTS_KEY, rememberProject } from "../lib/recent-projects";
import type { RecentProject } from "../types/recent-project";

export function useRecentProjects(path: string | null | undefined) {
  const [projects, setProjects] = useState<RecentProject[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      try {
        const stored = parseRecentProjects(localStorage.getItem(RECENT_PROJECTS_KEY));
        const next = path ? rememberProject(stored, path, Date.now()) : stored;
        setProjects(next);
        if (path) localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify(next));
        setStorageError(null);
      } catch {
        setStorageError("Zuletzt verwendete Projekte können nicht gespeichert werden.");
      }
    };
    sync();
    const onStorage = (event: StorageEvent) => {
      if (event.key === RECENT_PROJECTS_KEY || event.key === null) {
        try { setProjects(parseRecentProjects(localStorage.getItem(RECENT_PROJECTS_KEY))); setStorageError(null); }
        catch { setStorageError("Zuletzt verwendete Projekte können nicht geladen werden."); }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [path]);

  function forgetProject(projectPath: string) {
    try {
      const stored = parseRecentProjects(localStorage.getItem(RECENT_PROJECTS_KEY));
      const remaining = stored.filter(project => project.path !== projectPath);
      localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify(remaining));
      setProjects(remaining);
      setStorageError(null);
      return true;
    } catch {
      setStorageError("Der Eintrag konnte nicht aus dem Verlauf entfernt werden.");
      return false;
    }
  }

  return { projects, storageError, forgetProject };
}
