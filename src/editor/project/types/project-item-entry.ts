import type { Ref } from "react";
import type { ProjectItemRow } from "./project-workspace";

export interface ProjectItemEntryProps {
  row: ProjectItemRow;
  expanded: boolean;
  selected: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  onSelect: () => void;
  onOpen?: () => void;
}
