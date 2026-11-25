import { invoke, isTauri } from "@tauri-apps/api/core";
import type { IssueDraft } from "../types/ai-chat";

const NEW_ISSUE_URL = "https://github.com/Leon-Achteresch/l8editor/issues/new";
const LABELS = { bug: "bug", idea: "enhancement" } as const;
const MAX_BODY_LENGTH = 6000;

export function issueDraftUrl(draft: IssueDraft) {
  const query = new URLSearchParams({ title: draft.title, body: draft.body.slice(0, MAX_BODY_LENGTH), labels: LABELS[draft.kind] });
  return `${NEW_ISSUE_URL}?${query}`;
}

export async function openIssueDraft(draft: IssueDraft) {
  const url = issueDraftUrl(draft);
  if (isTauri()) await invoke("open_issue_draft", { url });
  else window.open(url, "_blank", "noopener,noreferrer");
  return url;
}
