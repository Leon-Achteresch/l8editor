import type { ProjectMenuAction } from "./project-menu";

export interface CommandMenuActionProps {
  action: ProjectMenuAction;
  onSelect: (onSelect: () => void) => void;
}
