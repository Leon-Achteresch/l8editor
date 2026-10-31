import type { ReactNode } from "react";

export interface MotionDisclosureProps {
  title: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  disabled?: boolean;
  className?: string;
}
