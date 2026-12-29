import type { ReactNode } from "react";
import type { GuideAnchor } from "@/features/guide/types/guide";

export interface MotionDisclosureProps {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  lazy?: boolean;
  disabled?: boolean;
  className?: string;
  guide?: GuideAnchor;
  onOpenChange?: (open: boolean) => void;
}
