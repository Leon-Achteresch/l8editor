export type StudioProblemKind = "answer" | "project" | "import" | "save" | "version" | "local" | "context" | "login" | "limit" | "interrupted";

export interface StudioProblem {
  kind: StudioProblemKind;
  message: string;
}
