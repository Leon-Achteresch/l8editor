import { findMeta, samePath } from "../../lib/studio-lists";
import type { StudioData } from "../../types/studio-state";
import type { StudioTarget } from "../types/studio-target";

export function studioTarget({ activeThreadId, newThreadProject, projects }: Pick<StudioData, "activeThreadId" | "newThreadProject" | "projects">): StudioTarget | null {
  const path = activeThreadId === null ? newThreadProject : findMeta(projects, activeThreadId)?.project ?? null;
  if (path === null) return null;
  const project = projects.find((candidate) => samePath(candidate.path, path));
  return { path, name: project?.name ?? path.split(/[\\/]/).at(-1) ?? path, exists: project?.exists ?? true };
}
