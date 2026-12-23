import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { useEditorDraftCommit } from "../../../hooks/use-editor-draft-commit";
import { readExpressionError, setExpression } from "../lib/expression-command";
import type { PropertyExpressionProps } from "../types/expression";

const FAILURE = "Expression konnte nicht übernommen werden.";

export function useExpressionDraft({ property, expression, context }: PropertyExpressionProps) {
  const [draft, setDraft] = useState(expression);
  const [source, setSource] = useState(expression);
  const committed = useRef(expression);
  const [failure, setFailure] = useState<string | null>(null);
  if (source !== expression) {
    setSource(expression);
    setDraft(expression);
    setFailure(null);
  }
  useEffect(() => { committed.current = expression; }, [expression]);
  const status = useQuery({
    queryKey: ["expression-error", context.projectGeneration, context.revision, context.comp, context.layer, property.path, context.time, expression],
    queryFn: () => readExpressionError(property, context), retry: false,
  });
  const save = async (next: string) => {
    if (next === expression || next === committed.current) return true;
    try {
      const saved = await setExpression(property, context, next);
      if (saved) committed.current = next;
      setFailure(saved ? null : FAILURE);
      return saved;
    } catch (cause) {
      setFailure(errorMessage(cause, FAILURE));
      return false;
    }
  };
  const formRef = useEditorDraftCommit(draft !== expression, () => save(draft));
  return { formRef, draft, setDraft, error: failure ?? status.data ?? null, dirty: draft !== expression, save, reset: () => setDraft(expression) };
}
