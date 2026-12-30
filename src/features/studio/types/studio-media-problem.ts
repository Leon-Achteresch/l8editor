export type StudioMediaProblem = "missing" | "empty" | "damaged" | "unsupported" | "locked";

export interface StudioCheckedMedia {
  path: string;
  problem: StudioMediaProblem | null;
}
