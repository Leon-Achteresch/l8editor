import type { KeyboardEvent, ReactNode } from "react";

export interface StudioLayoutState {
  sidebar: boolean;
  preview: boolean;
  narrowPreview: boolean;
  narrow: boolean | null;
  timeline: boolean;
  largeTimeline: boolean;
  maximized: boolean;
  tab: StudioPanelTab;
  seenProject: string | null;
  opening: { path: string } | null;
  jump: { thread: string; position: number } | null;
  toggleSidebar: () => void;
  showPreview: (narrow: boolean, shown: boolean) => void;
}

export type StudioPanelTab = "video" | "versions";

export interface StudioLayoutProps {
  narrow: boolean;
  sidebar: ReactNode;
  conversation: ReactNode;
  preview: ReactNode;
  maximized: boolean;
  onKeys: (event: KeyboardEvent) => void;
}
