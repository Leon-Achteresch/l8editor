import type { FeedbackDraft, ReportPart, StoredDraft } from "./feedback-draft";
import type { ReportRequest } from "./report-request";

export interface FeedbackState {
  drafts: StoredDraft[];
  formId: string | null;
  request: ReportRequest | null;
  screenshots: Record<string, string>;
  sendingId: string | null;
  start: (request: ReportRequest) => void;
  endRequest: () => void;
  openForm: (id?: string) => void;
  closeForm: () => void;
  adopt: (id: string, draft: FeedbackDraft) => void;
  edit: (id: string, patch: Partial<FeedbackDraft>) => void;
  setParts: (id: string, parts: ReportPart[]) => void;
  setScreenshot: (id: string, image: string | null) => void;
  update: (id: string, patch: Partial<Pick<StoredDraft, "state" | "url" | "tried">>) => void;
  setSending: (id: string | null) => void;
  remove: (id: string) => void;
}
