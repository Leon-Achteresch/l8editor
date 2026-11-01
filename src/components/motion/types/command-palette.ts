import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export type CommandItem = {
  id: string;
  label: string;
  group?: string;
  hint?: string;
  keywords?: string[];
  icon?: LucideIcon;
  badge?: ReactNode;
  disabled?: boolean;
  reason?: string;
  onSelect: () => void;
};

export interface CommandPaletteProps {
  items: CommandItem[];
  label?: string;
  categories?: string[];
  className?: string;
  backdropClassName?: string;
  /** Opens with Cmd/Ctrl + this key. Default: "k" */
  shortcut?: string;
  placeholder?: string;
  emptyMessage?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}
