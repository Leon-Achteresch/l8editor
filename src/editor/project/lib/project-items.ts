import { projectNameMatcher } from "../../lib/project-name-search";
import type { ProjectItem, ProjectItemRow } from "../types/project-workspace";

export function projectItemRows(items: ProjectItem[], expanded: number[], search: string): ProjectItemRow[] {
  const matches = projectNameMatcher(search);
  if (matches) return items.filter((item) => matches(item.name)).map((item) => ({ item, depth: 0 }));
  const visited = new Set<number>();
  const open = new Set(expanded);
  const children = new Map<number | null, ProjectItem[]>();
  for (const item of items) {
    const parent = item.parent ?? null;
    const siblings = children.get(parent);
    if (siblings) siblings.push(item);
    else children.set(parent, [item]);
  }
  const rows: ProjectItemRow[] = [];
  // An explicit stack also handles deeply nested imported folders without
  // exhausting the JavaScript call stack. Reverse pushes preserve sibling order.
  const pending: ProjectItemRow[] = (children.get(null) ?? []).map((item) => ({ item, depth: 0 })).reverse();
  while (pending.length) {
    const row = pending.pop();
    if (!row || visited.has(row.item.id)) continue;
    visited.add(row.item.id);
    rows.push(row);
    if (!open.has(row.item.id)) continue;
    const nested = children.get(row.item.id) ?? [];
    for (let index = nested.length - 1; index >= 0; index--) {
      pending.push({ item: nested[index], depth: row.depth + 1 });
    }
  }
  return rows;
}
