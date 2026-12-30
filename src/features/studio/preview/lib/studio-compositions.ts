import type { Snapshot } from "@/editor/types/editor";

export function studioCompositions(items: Snapshot["project"]["items"] = []) {
  const compositions = items.filter((item) => item.type === "Composition");
  const scenes = compositions.filter((item) => (item.usageCount ?? 0) > 0);
  return {
    videos: compositions.filter((item) => !scenes.includes(item)).toSorted((left, right) => (right.duration ?? 0) - (left.duration ?? 0)),
    scenes: scenes.toSorted((left, right) => left.name.localeCompare(right.name, "de", { numeric: true })),
  };
}
