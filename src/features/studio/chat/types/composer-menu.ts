import type { ReactNode } from "react";

export type ComposerTrigger = "@" | "#" | "/";

export interface ComposerToken {
  trigger: ComposerTrigger;
  query: string;
  start: number;
  end: number;
}

export interface ComposerOption {
  key: string;
  group: string;
  icon: ReactNode;
  label: string;
  detail?: string;
  onPick: () => void;
}

export interface StudioComposerMenuProps {
  id: string;
  options: ComposerOption[];
  selected: number;
  empty: string;
  onPick: (option: ComposerOption) => void;
  onHover: (index: number) => void;
}
