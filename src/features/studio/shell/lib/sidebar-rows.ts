import { foldCommandText } from "@/lib/fold-command-text";
import { allMetas, findMeta } from "../../lib/studio-lists";
import type { StudioProject, StudioThreadMeta } from "../../types/studio-thread";
import type { FoundRow, SidebarFilter, SidebarRow, ThreadRow } from "../types/studio-sidebar";

export const ARCHIVE_ROW = "archive";
const PINNED = "Angeheftet";
const PROJECTS = "Projekte";
const FOUND = "In Nachrichten";

interface RowPlace {
  parent: string | null;
  project: StudioProject | null;
  level: number;
}

export function projectKey(project: Pick<StudioProject, "path">) {
  return `project:${project.path ?? ""}`;
}

export function sidebarRows(projects: StudioProject[], { query, closed, archiveOpen, sort, projectOrder, unfolded, found }: SidebarFilter): SidebarRow[] {
  const words = foldCommandText(query.trim());
  const all = allMetas(projects);
  const known = new Set(all.map((thread) => thread.id));
  const agents = new Map<string, StudioThreadMeta[]>();
  for (const thread of all) if (thread.parent && known.has(thread.parent.thread)) agents.set(thread.parent.thread, [...agents.get(thread.parent.thread) ?? [], thread]);
  const time = (thread: StudioThreadMeta) => sort === "created" ? thread.createdAt : thread.updatedAt;
  const newest = (threads: StudioThreadMeta[]) => threads.toSorted((left, right) => time(right) - time(left));
  const matches = (title: string) => foldCommandText(title).includes(words);
  const agentsOf = (id: string) => (agents.get(id) ?? []).toSorted((left, right) => left.createdAt - right.createdAt);
  const isAgent = (thread: StudioThreadMeta) => thread.parent !== null && known.has(thread.parent.thread);
  const chats = (project: StudioProject) => project.threads.filter((thread) => !isAgent(thread));

  function wanted(project: StudioProject, archived: boolean) {
    const whole = matches(project.name);
    return chats(project).filter((thread) => thread.archived === archived && (whole || matches(thread.title) || agentsOf(thread.id).some((agent) => matches(agent.title))));
  }

  function rowsOf(threads: StudioThreadMeta[], place: (thread: StudioThreadMeta) => RowPlace): ThreadRow[] {
    return threads.flatMap((thread, index) => {
      const helpers = agentsOf(thread.id);
      const open = helpers.length > 0 && (Boolean(words) || unfolded(thread.id));
      const { parent, project, level } = place(thread);
      const row: ThreadRow = { kind: "thread", id: thread.id, parent, project, gap: false, thread, position: index + 1, count: threads.length, level, agents: helpers.length, open };
      const nested = open ? helpers.filter((agent) => !words || matches(agent.title) || matches(thread.title)).map((agent, at, shown): ThreadRow => (
        { kind: "thread", id: agent.id, parent: thread.id, project: null, gap: false, thread: agent, position: at + 1, count: shown.length, level: level + 1, agents: 0, open: false })) : [];
      return [row, ...nested];
    });
  }

  const pinned = projects.flatMap((project) => wanted(project, false).filter((thread) => thread.pinned).map((thread) => ({ thread, project })))
    .toSorted((left, right) => (left.thread.order ?? 0) - (right.thread.order ?? 0));
  const homes = new Map(pinned.map(({ thread, project }) => [thread.id, project]));
  const pinnedRows = rowsOf(pinned.map(({ thread }) => thread), (thread) => ({ parent: null, project: homes.get(thread.id) ?? null, level: 1 }));

  const place = (project: StudioProject) => { const index = projectOrder.indexOf(projectKey(project)); return index < 0 ? -1 : index; };
  const groups = projects
    .map((project) => ({ project, threads: newest(wanted(project, false).filter((thread) => !thread.pinned)) }))
    .filter(({ threads }) => threads.length > 0)
    .toSorted((left, right) => (sort === "own" ? place(left.project) - place(right.project) : 0) || time(right.threads[0]) - time(left.threads[0]));
  const lonely = (project: StudioProject) => chats(project).filter((thread) => !thread.archived && !thread.pinned).length === 1;
  const projectRows = groups.flatMap(({ project, threads }, index): SidebarRow[] => {
    if (lonely(project)) {
      const [first, ...rest] = rowsOf(threads, () => ({ parent: null, project, level: 1 }));
      return [{ ...first, gap: index > 0 && !lonely(groups[index - 1].project) }, ...rest];
    }
    const id = projectKey(project);
    const open = Boolean(words) || !closed.has(id);
    return [{ kind: "project", id, project, open, count: threads.length }, ...(open ? rowsOf(threads, () => ({ parent: id, project: null, level: 2 })) : [])];
  });

  const archived = newest(projects.flatMap((project) => wanted(project, true)));
  const archiveIsOpen = Boolean(words) || archiveOpen;
  const archiveRows: SidebarRow[] = archived.length ? [{ kind: "archive", id: ARCHIVE_ROW, open: archiveIsOpen, count: archived.length }, ...(archiveIsOpen ? rowsOf(archived, () => ({ parent: ARCHIVE_ROW, project: null, level: 2 })) : [])] : [];

  const foundRows = found.flatMap(({ thread, position, excerpt }): FoundRow[] => {
    const meta = findMeta(projects, thread);
    return meta && position !== null ? [{ kind: "found", id: `found:${thread}:${position}`, thread: meta, position, excerpt }] : [];
  });

  const labelled = (label: string, rows: SidebarRow[], shown = true): SidebarRow[] => shown && rows.length ? [{ ...rows[0], label }, ...rows.slice(1)] : rows;
  return [...labelled(PINNED, pinnedRows), ...labelled(PROJECTS, projectRows, pinnedRows.length > 0), ...archiveRows, ...labelled(FOUND, foundRows)];
}
