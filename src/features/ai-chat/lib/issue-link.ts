import { invoke, isTauri } from "@tauri-apps/api/core";
import type { IssueDraft } from "../types/ai-chat";

const NEW_ISSUE_URL = "https://github.com/Leon-Achteresch/l8editor/issues/new";
const LABELS = { bug: "bug", idea: "enhancement" } as const;
const MAX_TITLE_LENGTH = 200;
const MAX_URL_LENGTH = 7000;
const SHRINK_FACTOR = 0.8;

export function issueDraftUrl(draft: IssueDraft) {
  const title = draft.title.slice(0, MAX_TITLE_LENGTH);
  const build = (body: string) => `${NEW_ISSUE_URL}?${new URLSearchParams({ title, body, labels: LABELS[draft.kind] })}`;
  let body = draft.body;
  while (body && build(body).length > MAX_URL_LENGTH) body = body.slice(0, Math.floor(body.length * SHRINK_FACTOR));
  return build(body);
}

export async function openIssueDraft(draft: IssueDraft) {
  const url = issueDraftUrl(draft);
  if (isTauri()) await invoke("open_issue_draft", { url });
  else window.open(url, "_blank", "noopener,noreferrer");
  return url;
}
