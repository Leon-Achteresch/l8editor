import type { StudioProject, StudioThread, StudioThreadMeta } from "../types/studio-thread";

const WINDOWS_PATH = /^([a-z]:|\\\\)/i;

export function pathKey(path: string) {
  return WINDOWS_PATH.test(path) ? path.replaceAll("\\", "/").toLowerCase() : path;
}

export function samePath(left: string | null, right: string | null) {
  return left === null || right === null ? left === right : pathKey(left) === pathKey(right);
}

export function metaOf({ id, project, title, createdAt, updatedAt, archived, unread, pinned, order, parent }: StudioThread): StudioThreadMeta {
  return { id, project, title, createdAt, updatedAt, archived, unread, pinned, order, parent };
}

function projectName(path: string | null) {
  return path?.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, "") ?? "Ohne Projekt";
}

export function findMeta(projects: StudioProject[], id: string) {
  return projects.flatMap((project) => project.threads).find((thread) => thread.id === id);
}

export function allMetas(projects: StudioProject[]) {
  return projects.flatMap((project) => project.threads);
}

export function oldestFirst(threads: StudioThreadMeta[]) {
  return threads.toReversed().toSorted((left, right) => left.createdAt - right.createdAt);
}

export function childrenOf(projects: StudioProject[], id: string) {
  return oldestFirst(allMetas(projects).filter((thread) => thread.parent?.thread === id));
}

export function withoutThread(projects: StudioProject[], id: string): StudioProject[] {
  return projects.flatMap((project) => {
    const threads = project.threads.filter((thread) => thread.id !== id);
    if (threads.length === project.threads.length) return [project];
    return threads.length ? [{ ...project, threads }] : [];
  });
}

export function withThreadMeta(projects: StudioProject[], meta: StudioThreadMeta): StudioProject[] {
  const home = projects.find((project) => samePath(project.path, meta.project));
  const known = home?.threads.some((thread) => thread.id === meta.id);
  if (home && known) {
    const threads = home.threads.map((thread) => thread.id === meta.id ? meta : thread);
    return projects.map((project) => project === home ? { ...home, threads, updatedAt: Math.max(home.updatedAt, meta.updatedAt) } : project);
  }
  const others = withoutThread(projects, meta.id);
  const target = others.find((project) => samePath(project.path, meta.project))
    ?? { path: meta.project, name: projectName(meta.project), updatedAt: meta.updatedAt, exists: true, threads: [] };
  const joined = { ...target, updatedAt: Math.max(target.updatedAt, meta.updatedAt), threads: [meta, ...target.threads] };
  return [joined, ...others.filter((project) => project !== target)];
}
