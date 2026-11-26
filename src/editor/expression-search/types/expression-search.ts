import type { z } from "zod";
import type { expressionHitSchema } from "../lib/expression-search";
import type { ExecuteCommand } from "../../inspector/types/properties";

export type ExpressionHit = z.infer<typeof expressionHitSchema>;
export type ExpressionMatchPreviewProps = Pick<ExpressionHit, "excerpt" | "line" | "matchRange">;
export interface ExpressionSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectGeneration: number;
  projectPath: string | null;
  revision: number;
  busy: boolean;
  execute: ExecuteCommand;
  onReveal: (hit: ExpressionHit) => void;
}
export interface ExpressionFilterTarget {
  generation: number;
  comp: number;
  layer: number;
}
