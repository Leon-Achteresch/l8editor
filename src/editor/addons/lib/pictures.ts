import type { ProjectItem } from "../../project/types/project-workspace";

const COMPOSITION = "Composition";
const PICTURE_TYPES = new Set(["Video", "Image", "Image Sequence", COMPOSITION]);

export function pictures(items: ProjectItem[]) {
  const shown = items.filter((item) => PICTURE_TYPES.has(item.type) && Boolean(item.size && item.size[0] > 0 && item.size[1] > 0));
  return [...shown.filter((item) => item.type !== COMPOSITION), ...shown.filter((item) => item.type === COMPOSITION)];
}
