import type { ReactNode } from "react";

export interface SettingsLayoutProps {
  title: string;
  description: string;
  section: "desktop" | "mcp" | "license" | "health";
  children: ReactNode;
}
