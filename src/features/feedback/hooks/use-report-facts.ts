import { useCallback, useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { recentErrors } from "@/features/errors/lib/error-log";
import { useProjectStore } from "@/stores/project-store";
import { readFacts } from "../lib/feedback-client";
import { useFeedbackStore } from "../lib/feedback-store";
import { createRedactor } from "../lib/redact";
import { reportParts } from "../lib/report-parts";
import type { FeedbackFacts } from "../types/feedback-facts";

export function useReportFacts(id: string) {
  const path = useProjectStore((state) => state.path);
  const epoch = useProjectStore((state) => state.epoch);
  const seen = useRef(new Set<string>());
  const facts = useQuery({ queryKey: ["feedback", "facts", id, path, epoch], queryFn: readFacts, staleTime: 0, gcTime: 0, retry: false, networkMode: "always" });
  const parts = useFeedbackStore((state) => state.drafts.find((stored) => stored.id === id)?.parts ?? null);
  const setParts = useFeedbackStore((state) => state.setParts);
  const shownError = useFeedbackStore((state) => state.formId === id ? state.request?.error ?? null : null);
  const settled = !facts.isPending;
  const complete = parts !== null && (!shownError || parts.some((part) => part.id === "errors"));

  const redactorFor = useCallback((data: FeedbackFacts | null | undefined) => {
    for (const word of data?.privateWords ?? []) seen.current.add(word);
    return createRedactor({ userName: data?.userName ?? null, privateWords: [...seen.current] });
  }, []);
  const redact = useMemo(() => redactorFor(facts.data), [redactorFor, facts.data]);

  useEffect(() => {
    if (!settled || complete) return;
    const built = reportParts(facts.data ?? null, shownError, recentErrors(), redact);
    setParts(id, parts ? [...parts, ...built.filter((part) => part.id === "errors")] : built);
  }, [settled, complete, parts, shownError, id, facts.data, redact, setParts]);

  const refresh = async () => redactorFor((await facts.refetch()).data);

  return { parts, redact, refresh, pending: !settled || !parts, namesUnknown: settled && (facts.isError || facts.data?.projectChecked === false) };
}
