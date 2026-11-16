import type { ReactNode } from "react";
import type { LayoutProfileGroups } from "./layout-profiles";

export interface EditorLayoutProps {
  groups?: LayoutProfileGroups;
  library: ReactNode;
  viewer: ReactNode;
  inspector: ReactNode;
  timeline: ReactNode;
}

export interface EditorLayoutSlotProps {
  name: string;
}
