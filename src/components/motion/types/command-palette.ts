import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type CommandItem = {
  id: string;
  label: string;
  group?: string;
  hint?: string;
  keywords?: string[];
  icon?: LucideIcon;
  badge?: ReactNode;
  preview?: ReactNode;
  disabled?: boolean;
  reason?: string;
  onSelect: () => void;
};

export interface CommandPaletteProps {
  query?: string;
  onQueryChange?: (query: string) => void;
  filterItems?: boolean;
  closeOnSelect?: boolean;
  status?: string;
  detail?: (item: CommandItem | undefined, showItem: (id: string) => void) => ReactNode;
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
