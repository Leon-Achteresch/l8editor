import type { RecentProject } from "./recent-project";

export interface RecentProjectCardProps {
  project: RecentProject;
  current: boolean;
  disabled: boolean;
  onOpen: () => void;
}
