import { useQuery } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { loadOpenIssues } from "../lib/feedback-client";
import { similarIssues } from "../lib/similar-issues";
import type { FeedbackDraft } from "../types/feedback-draft";

export function useSimilarIssues(draft: FeedbackDraft) {
  const issues = useQuery({ queryKey: ["feedback", "issues"], queryFn: loadOpenIssues, enabled: isTauri(), retry: false, networkMode: "always" });
  return { similar: issues.data ? similarIssues(draft, issues.data) : [], failed: issues.isError };
}
