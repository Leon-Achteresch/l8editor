import { projectItemName } from "./project-item-name";
import { projectNameMatcher } from "../../lib/project-name-search";
import type { ProjectFolderLocation, ProjectItemIndex } from "../types/project-item-index";
import type { ProjectItem, ProjectItemRow } from "../types/project-workspace";

export function indexProjectItems(items: readonly ProjectItem[]): ProjectItemIndex {
  const children = new Map<number | null, ProjectItem[]>();
  for (const item of items) {
    const parent = item.parent ?? null;
    const siblings = children.get(parent);
    if (siblings) siblings.push(item);
    else children.set(parent, [item]);
  }

  // Only folders reachable from the root can be revealed in the project tree.
  const folders = new Map<number, ProjectFolderLocation>();
  const pending = (children.get(null) ?? []).filter(item => item.type === "Folder");
  while (pending.length) {
    const folder = pending.pop();
    if (!folder || folders.has(folder.id)) continue;
    const parent = folder.parent ?? null;
    const prefix = parent === null ? undefined : folders.get(parent)?.path;
    folders.set(folder.id, { parent, path: prefix ? `${prefix} / ${projectItemName(folder)}` : projectItemName(folder) });
    for (const child of children.get(folder.id) ?? []) {
      if (child.type === "Folder") pending.push(child);
    }
  }
  return { items, children, folders };
}

export function projectFolderPath(index: ProjectItemIndex, item: ProjectItem) {
  return item.parent == null ? "Projektwurzel" : index.folders.get(item.parent)?.path ?? null;
}

export function projectItemRows(index: ProjectItemIndex, expanded: ReadonlySet<number>, search: string): ProjectItemRow[] {
  const matches = projectNameMatcher(search);
  if (matches) {
    return index.items.filter(item => matches(projectItemName(item)) || matches(item.name)).map(item => ({
      item,
      depth: 0,
      folderPath: projectFolderPath(index, item),
    }));
  }
  const visited = new Set<number>();
  const rows: ProjectItemRow[] = [];
  // Reverse pushes preserve sibling order without recursing into imported folders.
  const pending: ProjectItemRow[] = (index.children.get(null) ?? []).map(item => ({ item, depth: 0 })).reverse();
  while (pending.length) {
    const row = pending.pop();
    if (!row || visited.has(row.item.id)) continue;
    visited.add(row.item.id);
    rows.push(row);
    if (row.item.type !== "Folder" || !expanded.has(row.item.id)) continue;
    const nested = index.children.get(row.item.id) ?? [];
    for (let i = nested.length - 1; i >= 0; i--) {
      pending.push({ item: nested[i], depth: row.depth + 1 });
    }
  }
  return rows;
}

export function expandProjectItem(index: ProjectItemIndex, expanded: ReadonlySet<number>, item: ProjectItem) {
  const next = new Set(expanded);
  let id = item.type === "Folder" ? item.id : item.parent;
  while (id != null) {
    const folder = index.folders.get(id);
    if (!folder) break;
    next.add(id);
    id = folder.parent;
  }
  return next;
}
