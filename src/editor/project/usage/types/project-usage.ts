import type { ExecuteCommand } from "../../../inspector/types/properties";
import type { ProjectItemIndex } from "../../types/project-item-index";

export interface ProjectUsageMenuProps {
  itemId: number;
  index: ProjectItemIndex;
  generation: number;
  revision: number;
  busy: boolean;
  execute: ExecuteCommand;
}
