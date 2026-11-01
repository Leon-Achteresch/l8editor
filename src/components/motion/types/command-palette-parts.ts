import type { CommandItem } from "./command-palette";

export interface CommandMatchTextProps {
  text: string;
  query: string;
}

export interface CommandKeysProps {
  hint: string;
}

export interface CommandPaletteOptionProps {
  item: CommandItem;
  index: number;
  uid: string;
  query: string;
  active: boolean;
  reduce: boolean | null;
  hasIcons: boolean;
  onHover: () => void;
  onSelect: () => void;
}

export interface CommandPaletteScopesProps {
  scopes: string[];
  active: string;
  total: number;
  counts: ReadonlyMap<string, number>;
  onSelect: (scope: string) => void;
}

export interface CommandPaletteFooterProps {
  count: number;
  scoped: boolean;
}
