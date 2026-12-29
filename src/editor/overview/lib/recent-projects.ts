import { z } from "zod";
import type { RecentProject } from "../types/recent-project";

export const RECENT_PROJECTS_KEY = "l8.recent-projects";
export const MAX_RECENT_PROJECTS = 20;
const recentProjectSchema = z.object({
  path: z.string().refine(path => path.trim().length > 0),
  openedAt: z.number().finite().nonnegative().max(8.64e15),
});

export function parseRecentProjects(value: string | null): RecentProject[] {
  if (!value) return [];
  let entries: unknown;
  try {
    entries = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(entries)) return [];

  const latestByPath = new Map<string, RecentProject>();
  for (const entry of entries) {
    const parsed = recentProjectSchema.safeParse(entry);
    if (!parsed.success) continue;
    const project = parsed.data;
    const previous = latestByPath.get(project.path);
    if (!previous || project.openedAt > previous.openedAt) latestByPath.set(project.path, project);
  }
  return [...latestByPath.values()].sort((a, b) => b.openedAt - a.openedAt).slice(0, MAX_RECENT_PROJECTS);
}

export function rememberProject(projects: RecentProject[], path: string, openedAt: number): RecentProject[] {
  return [{ path, openedAt }, ...projects.filter((project) => project.path !== path)].slice(0, MAX_RECENT_PROJECTS);
}

export function forgetRecentProject(path: string) {
  const remaining = parseRecentProjects(localStorage.getItem(RECENT_PROJECTS_KEY)).filter((project) => project.path !== path);
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify(remaining));
  window.dispatchEvent(new StorageEvent("storage", { key: RECENT_PROJECTS_KEY }));
}

export function projectFileName(path: string | null | undefined) {
  return path?.split(/[\\/]/).pop() || "Unbenanntes Projekt";
}
