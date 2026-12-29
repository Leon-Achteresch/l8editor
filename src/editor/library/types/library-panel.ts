import type { ReactNode } from "react";
import type { LIBRARY_TABS } from "../lib/library-tabs";

export type LibraryTab = (typeof LIBRARY_TABS)[number];

export interface LibraryPanelProps {
  tab: LibraryTab;
  onTabChange: (tab: LibraryTab) => void;
  media: ReactNode;
  mediaCount: number;
  effects: ReactNode;
  addons: ReactNode;
  scene3d: ReactNode;
}
