import type { ReactNode } from "react";

export interface ProjectThumbnailProviderProps {
  generation: number;
  revision: number;
  children: ReactNode;
}
