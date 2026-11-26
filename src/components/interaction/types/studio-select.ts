import type { ReactNode } from "react";

export interface StudioSelectOption {
  value: string | number;
  label: ReactNode;
  disabled?: boolean;
}

export interface StudioSelectProps {
  "aria-label": string;
  options: readonly StudioSelectOption[] | {
    currentLabel: ReactNode;
    load: () => readonly StudioSelectOption[];
  };
  value: string | number;
  disabled?: boolean;
  onValueChange: (value: string) => void;
}
