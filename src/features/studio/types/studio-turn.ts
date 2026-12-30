export type StudioApproval = "ask" | "auto";

export type StudioEffort = "low" | "medium" | "high";

export interface StudioTurn {
  thread: string;
  approval: StudioApproval;
  effort: StudioEffort | null;
  plan: boolean;
  address: string | null;
}
