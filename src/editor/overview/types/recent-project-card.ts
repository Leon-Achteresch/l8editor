import type { RecentProject } from "./recent-project";

export interface RecentProjectCardProps {
  project: RecentProject;
  folder?: string;
  current: boolean;
  disabled: boolean;
  onOpen: () => void;
  onRemove: () => void;
}
