import { useMemo } from "react";
import type { ProjectItem } from "../types/project-workspace";

export function useProjectCompositions(items: ProjectItem[] | undefined) {
  return useMemo(() => items?.filter(item => item.type === "Composition") ?? [], [items]);
}
