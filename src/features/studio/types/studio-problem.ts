export type StudioProblemKind = "answer" | "project" | "import" | "missing" | "save" | "version" | "local" | "context" | "login" | "limit" | "interrupted";

export interface StudioProblem {
  kind: StudioProblemKind;
  message: string;
}
