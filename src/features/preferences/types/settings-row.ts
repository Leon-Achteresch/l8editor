import type { ReactNode, Ref } from "react";

export interface SettingsRowProps {
  ref?: Ref<HTMLDivElement>;
  highlighted?: boolean;
  title: string;
  description?: ReactNode;
  control?: ReactNode;
  children?: ReactNode;
}
