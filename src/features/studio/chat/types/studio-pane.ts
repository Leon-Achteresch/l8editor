import type { ReactNode } from "react";

export type StudioPane = "active" | "beside";

export interface StudioChatPaneProps {
  pane: StudioPane;
  split: boolean;
  children: ReactNode;
}
