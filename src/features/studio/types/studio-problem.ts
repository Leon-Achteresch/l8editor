export type StudioProblemKind = "answer" | "project" | "import" | "missing" | "save" | "version" | "local" | "provider" | "context" | "login" | "limit" | "interrupted";

export interface StudioProblem {
  kind: StudioProblemKind;
  message: string;
  files?: string[];
}
