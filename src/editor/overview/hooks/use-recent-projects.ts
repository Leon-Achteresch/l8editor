import { listProjectCheckpoints } from "@/convex/sync/lib/project-checkpoint";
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
    let active = true;
    const syncCloud = () => {
      void listProjectCheckpoints().then(cloud => {
        if (!active) return;
        setProjects(current => [...cloud, ...current.filter(project => !cloud.some(item => item.path === project.path))]);
      }).catch(() => { if (active) setStorageError("Gespeicherte Projekte konnten nicht geladen werden."); });
    };
    syncCloud();
    window.addEventListener("workspace-documents-changed", syncCloud);
    const onStorage = (event: StorageEvent) => {
      if (event.key === RECENT_PROJECTS_KEY || event.key === null) {
        try { setProjects(parseRecentProjects(localStorage.getItem(RECENT_PROJECTS_KEY))); setStorageError(null); }
        catch { setStorageError("Zuletzt verwendete Projekte können nicht geladen werden."); }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => { active = false; window.removeEventListener("storage", onStorage); window.removeEventListener("workspace-documents-changed", syncCloud); };
  }, [path]);

  return { projects, storageError };
}
