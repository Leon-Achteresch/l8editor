export type StudioProblemKind = "answer" | "project" | "import" | "save" | "local" | "context" | "login" | "speech" | "interrupted";

export interface StudioProblem {
  kind: StudioProblemKind;
  message: string;
  retry: boolean;
}
