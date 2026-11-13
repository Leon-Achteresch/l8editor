import type { ReactNode } from "react";

export interface PanelBoundaryProps {
  name: string;
  children: ReactNode;
}

export interface PanelBoundaryState {
  failed: boolean;
}
