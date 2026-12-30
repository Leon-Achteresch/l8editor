import type { ReactNode } from "react";

export interface StudioLayoutState {
  sidebar: boolean;
  preview: boolean;
  narrowPreview: boolean;
  narrow: boolean | null;
  seenProject: string | null;
  opening: { path: string } | null;
  toggleSidebar: () => void;
  showPreview: (narrow: boolean, shown: boolean) => void;
}

export interface StudioLayoutProps {
  narrow: boolean;
  sidebar: ReactNode;
  conversation: ReactNode;
  preview: ReactNode;
}
