import type { StudioData } from "../../types/studio-state";
import { findMeta, samePath } from "../../lib/studio-lists";

const NEW_VIDEO = "Neues Video";
const NEW_CHAT = "Neuer Chat";

export function threadHeading({ activeThreadId, newThreadProject, projects, threads }: Pick<StudioData, "activeThreadId" | "newThreadProject" | "projects" | "threads">) {
  const meta = activeThreadId === null ? undefined : threads[activeThreadId] ?? findMeta(projects, activeThreadId);
  const parent = meta?.parent ? findMeta(projects, meta.parent.thread) : undefined;
  const path = meta ? meta.project : newThreadProject;
  return {
    project: path === null ? null : projects.find((project) => samePath(project.path, path))?.name ?? null,
    parentId: parent?.id ?? null, parentTitle: parent?.title ?? null,
    title: meta?.title ?? (newThreadProject === null ? NEW_VIDEO : NEW_CHAT),
    version: activeThreadId === null ? null : threads[activeThreadId]?.versions.at(-1)?.number || null,
  };
}
