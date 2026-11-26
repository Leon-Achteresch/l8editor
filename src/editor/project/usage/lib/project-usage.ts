import { z } from "zod";
import { engineCall } from "../../../lib/engine";
import { projectFolderPath } from "../../lib/project-items";
import type { ProjectItemIndex } from "../../types/project-item-index";

const positiveId = z.number().int().positive().safe();
const usageSchema = z.object({
  item: positiveId,
  count: z.number().int().nonnegative().safe(),
  comps: z.array(z.object({ id: positiveId, name: z.string(), layers: z.number().int().positive().safe() })),
});

export async function readProjectUsage(itemId: number) {
  const parsed = usageSchema.safeParse(await engineCall("project.usedIn", { item: itemId }));
  if (!parsed.success || parsed.data.item !== itemId) throw new Error("Verwendungen konnten nicht zugeordnet werden.");
  const { comps, count } = parsed.data;
  if (new Set(comps.map(comp => comp.id)).size !== comps.length || comps.reduce((sum, comp) => sum + comp.layers, 0) !== count) {
    throw new Error("Die Liste der Verwendungen ist unvollständig.");
  }
  return comps;
}

export function usageLocations(comps: z.infer<typeof usageSchema>["comps"], index: ProjectItemIndex) {
  const names = new Set<string>();
  const duplicates = new Set<string>();
  for (const comp of comps) {
    if (names.has(comp.name)) duplicates.add(comp.name);
    names.add(comp.name);
  }
  const labels = new Map<number, string>();
  if (!duplicates.size) return labels;
  const folderPaths = new Map<number, string>();
  for (const item of index.items) {
    if (item.type === "Composition" && duplicates.has(item.name)) {
      folderPaths.set(item.id, projectFolderPath(index, item) ?? "Ordner unbekannt");
    }
  }
  const firstAtPath = new Map<string, number>();
  for (const { id, name } of comps) {
    if (!duplicates.has(name)) continue;
    const path = folderPaths.get(id) ?? "Ordner unbekannt";
    const key = JSON.stringify([name, path]);
    const first = firstAtPath.get(key);
    if (first === undefined) {
      firstAtPath.set(key, id);
      labels.set(id, path);
    } else {
      labels.set(first, `${path} · #${first}`);
      labels.set(id, `${path} · #${id}`);
    }
  }
  return labels;
}
