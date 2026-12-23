import type { ProjectItem } from "../types/project-workspace";

const DEFAULT_FOLDER_LABELS: ReadonlyMap<string, string> = new Map([["Solids", "Farbflächen"], ["Precomps", "Unterkompositionen"]]);

export function projectItemName(item: Pick<ProjectItem, "name" | "type">): string {
  return item.type === "Folder" ? DEFAULT_FOLDER_LABELS.get(item.name) ?? item.name : item.name;
}
