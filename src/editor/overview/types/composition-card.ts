import type { ProjectItem } from "../../project/types/project-workspace";

export interface CompositionCardProps {
  item: ProjectItem;
  active: boolean;
  disabled: boolean;
  onOpen: () => void;
}
