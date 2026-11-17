import type { z } from "zod";
import type { variantTreeSchema } from "../lib/composition-variant";
import type { ExecuteCommand } from "../../../inspector/types/properties";

export type VariantTree = z.infer<typeof variantTreeSchema>;
export interface CompositionVariantProps {
  root: number;
  name: string;
  generation: number;
  revision: number;
  busy: boolean;
  execute: ExecuteCommand;
}
export interface CompositionVariantDialogProps extends CompositionVariantProps {
  onClose: () => void;
}
