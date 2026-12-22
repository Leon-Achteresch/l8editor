import type { ReactNode } from "react";

export interface TimelineToolsProps {
  slot?: HTMLElement | null;
  active: boolean;
  children: ReactNode;
}
