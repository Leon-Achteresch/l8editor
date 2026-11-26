import type { ProjectItem } from "./project-workspace";

export interface ProjectFolderLocation {
  path: string;
  parent: number | null;
}

export interface ProjectItemIndex {
  items: readonly ProjectItem[];
  children: ReadonlyMap<number | null, readonly ProjectItem[]>;
  folders: ReadonlyMap<number, ProjectFolderLocation>;
}
