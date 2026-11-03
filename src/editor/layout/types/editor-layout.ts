import type { ReactNode } from "react";

export interface EditorLayoutProps {
  project: ReactNode;
  viewer: ReactNode;
  inspector: ReactNode;
  timeline: ReactNode;
}

export interface EditorLayoutSlotProps {
  name: string;
}
