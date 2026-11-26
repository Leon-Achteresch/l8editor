import type { Ref, RefCallback } from "react";
import type { ProjectFolderKey, ProjectItem, ProjectItemRow } from "./project-workspace";

export interface ProjectItemEntryProps {
  row: ProjectItemRow;
  expanded: boolean;
  selected: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  virtual?: { index: number; offset: number; count: number; measure: RefCallback<HTMLLIElement> };
  onSelect: () => void;
  onFolderKey: (item: ProjectItem, key: ProjectFolderKey) => void;
  onOpen?: () => void;
}
