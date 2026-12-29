import type { ReactNode } from "react";

export interface StudioLayoutState {
  sidebar: boolean;
  preview: boolean;
  narrowPreview: boolean;
  seenProject: string | null;
  toggleSidebar: () => void;
  togglePreview: (narrow: boolean) => void;
}

export interface StudioLayoutProps {
  narrow: boolean;
  sidebar: ReactNode;
  conversation: ReactNode;
  preview: ReactNode;
}
