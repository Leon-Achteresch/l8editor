import type { ExpressionFilterTarget } from "../types/expression-search";

export function resolveExpressionFilter(filter: string, target: ExpressionFilterTarget | null, generation: number, comp?: number, layer?: number) {
  if (!filter.startsWith("path:")) return filter;
  return target?.generation === generation && target.comp === comp && target.layer === layer ? filter : "";
}
