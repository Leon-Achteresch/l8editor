import { z } from "zod";
import type { RecentProject } from "../types/recent-project";

export const RECENT_PROJECTS_KEY = "l8.recent-projects";
export const MAX_RECENT_PROJECTS = 20;
const recentProjectsSchema = z.array(z.object({
  path: z.string().trim().min(1),
  openedAt: z.number().finite().nonnegative().max(8.64e15),
}));

export function parseRecentProjects(value: string | null): RecentProject[] {
  if (!value) return [];
  try {
    const parsed = recentProjectsSchema.safeParse(JSON.parse(value));
    if (!parsed.success) return [];
    const paths = new Set<string>();
    return parsed.data.sort((a, b) => b.openedAt - a.openedAt).filter(({ path }) => {
      if (paths.has(path)) return false;
      paths.add(path);
      return true;
    }).slice(0, MAX_RECENT_PROJECTS);
  } catch {
    return [];
  }
}

export function rememberProject(projects: RecentProject[], path: string, openedAt: number): RecentProject[] {
  return [{ path, openedAt }, ...projects.filter((project) => project.path !== path)].slice(0, MAX_RECENT_PROJECTS);
}

export function projectFileName(path: string | null | undefined) {
  return path?.split(/[\\/]/).pop() || "Unbenanntes Projekt";
}
