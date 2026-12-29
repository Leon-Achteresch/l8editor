import type { MouseEvent } from "react";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { Snapshot } from "../../types/editor";

export interface ProjectWorkspaceProps {
  generation?: number;
  revision?: number;
  project: Pick<Snapshot["project"], "items"> | null;
  active: boolean;
  busy: boolean;
  unavailable?: boolean;
  execute: ExecuteCommand;
  onCreate?: (event?: MouseEvent<HTMLButtonElement>) => void;
}
export type ProjectItem = NonNullable<ProjectWorkspaceProps["project"]>["items"][number];
export type ProjectFolderKey = "ArrowLeft" | "ArrowRight";
export interface ProjectItemRow {
  item: ProjectItem;
  depth: number;
  folderPath?: string | null;
}
