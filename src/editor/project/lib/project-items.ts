import type { ProjectItem, ProjectItemRow } from "../types/project-workspace";

export function projectItemRows(items: ProjectItem[], expanded: number[], search: string): ProjectItemRow[] {
  const filter = search.trim().toLocaleLowerCase();
  if (filter) return items.filter((item) => item.name.toLocaleLowerCase().includes(filter)).map((item) => ({ item, depth: 0 }));
  const visited = new Set<number>();
  const rows: ProjectItemRow[] = [];
  const append = (parent: number | null, depth: number) => {
    for (const item of items.filter((entry) => (entry.parent ?? null) === parent)) {
      if (visited.has(item.id)) continue;
      visited.add(item.id);
      rows.push({ item, depth });
      if (expanded.includes(item.id)) append(item.id, depth + 1);
    }
  };
  append(null, 0);
  return rows;
}
