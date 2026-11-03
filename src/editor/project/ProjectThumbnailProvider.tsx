import { useProjectThumbnailRefresh } from "./hooks/use-project-thumbnail-refresh";
import { ProjectThumbnailContext } from "./lib/project-thumbnail-context";
import type { ProjectThumbnailProviderProps } from "./types/project-thumbnail-provider";

export function ProjectThumbnailProvider({ generation = 0, revision, children }: ProjectThumbnailProviderProps) {
  useProjectThumbnailRefresh(generation, revision);
  return <ProjectThumbnailContext value={generation}>{children}</ProjectThumbnailContext>;
}
