import type { ReactNode } from "react";

export interface SettingsRowProps {
  title: string;
  description?: ReactNode;
  control?: ReactNode;
  children?: ReactNode;
}
