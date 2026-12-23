import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { readExpressionError, setExpression } from "../lib/expression-command";
import type { PropertyExpressionProps } from "../types/expression";

const FAILURE = "Expression konnte nicht übernommen werden.";

export function useExpressionDraft({ property, expression, context }: PropertyExpressionProps) {
  const [draft, setDraft] = useState(expression);
  const [source, setSource] = useState(expression);
  const [failure, setFailure] = useState<string | null>(null);
  if (source !== expression) {
    setSource(expression);
    setDraft(expression);
    setFailure(null);
  }
  const status = useQuery({
    queryKey: ["expression-error", context.projectGeneration, context.revision, context.comp, context.layer, property.path, context.time, expression],
    queryFn: () => readExpressionError(property, context), retry: false,
  });
  const save = async (next: string) => {
    if (next === expression) return;
    try {
      setFailure(await setExpression(property, context, next) ? null : FAILURE);
    } catch (cause) {
      setFailure(errorMessage(cause, FAILURE));
    }
  };
  return { draft, setDraft, error: failure ?? status.data ?? null, dirty: draft !== expression, save, reset: () => setDraft(expression) };
}
