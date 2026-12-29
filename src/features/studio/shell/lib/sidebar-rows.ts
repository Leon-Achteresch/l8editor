import { foldCommandText } from "@/lib/fold-command-text";
import type { StudioProject, StudioThreadMeta } from "../../types/studio-thread";
import type { SidebarFilter, SidebarRow, ThreadRow } from "../types/studio-sidebar";

export const ARCHIVE_ROW = "archive";

function newestFirst(threads: StudioThreadMeta[]) {
  return threads.toSorted((left, right) => right.updatedAt - left.updatedAt);
}

function threadRows(parent: string, threads: StudioThreadMeta[]): ThreadRow[] {
  return threads.map((thread, index) => ({ kind: "thread", id: thread.id, parent, thread, position: index + 1, count: threads.length }));
}

export function projectKey(project: Pick<StudioProject, "path">) {
  return `project:${project.path ?? ""}`;
}

export function sidebarRows(projects: StudioProject[], { query, closed, archiveOpen }: SidebarFilter): SidebarRow[] {
  const words = foldCommandText(query.trim());
  const found = (project: StudioProject, archived: boolean) => {
    const whole = foldCommandText(project.name).includes(words);
    return newestFirst(project.threads.filter((thread) => thread.archived === archived && (whole || foldCommandText(thread.title).includes(words))));
  };
  const groups = projects
    .map((project) => ({ project, threads: found(project, false) }))
    .filter(({ threads }) => threads.length > 0)
    .toSorted((left, right) => right.threads[0].updatedAt - left.threads[0].updatedAt);
  const rows = groups.flatMap(({ project, threads }): SidebarRow[] => {
    const id = projectKey(project);
    const open = Boolean(words) || !closed.has(id);
    return [{ kind: "project", id, project, open, count: threads.length }, ...(open ? threadRows(id, threads) : [])];
  });
  const archived = newestFirst(projects.flatMap((project) => found(project, true)));
  if (!archived.length) return rows;
  const open = Boolean(words) || archiveOpen;
  return [...rows, { kind: "archive", id: ARCHIVE_ROW, open, count: archived.length }, ...(open ? threadRows(ARCHIVE_ROW, archived) : [])];
}
