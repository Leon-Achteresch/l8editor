import type { ProjectPanelProps } from "../../types/project-panel";

export type ProjectWorkspaceProps = ProjectPanelProps;
export type ProjectItem = NonNullable<ProjectPanelProps["project"]>["items"][number];
export interface ProjectItemRow {
  item: ProjectItem;
  depth: number;
}
