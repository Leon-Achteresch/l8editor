export type FeedbackKind = "bug" | "idea";

export interface FeedbackDraft {
  kind: FeedbackKind;
  title: string;
  area: string;
  description: string;
  steps: string;
  expected: string;
  actual: string;
}

export type ReportPartId = "app" | "system" | "project" | "errors" | "crash";

export interface ReportPart {
  id: ReportPartId;
  text: string;
  included: boolean;
}

export type DraftState = "editing" | "opened" | "sent";

export interface IssueText {
  title: string;
  body: string;
}

export interface StoredDraft {
  id: string;
  submission: string;
  draft: FeedbackDraft;
  parts: ReportPart[] | null;
  state: DraftState;
  url: string | null;
  tried: IssueText | null;
  edited: boolean;
}
