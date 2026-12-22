import type { ReactNode } from "react";

export interface MotionDisclosureProps {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  lazy?: boolean;
  disabled?: boolean;
  className?: string;
  onOpenChange?: (open: boolean) => void;
}
