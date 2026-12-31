export type StudioApproval = "ask" | "auto";

export type StudioEffort = "low" | "medium" | "high";

export type StudioTurnPlace = "app" | "background";

export interface StudioTurn {
  thread: string;
  place: StudioTurnPlace;
  files: string[];
  approval: StudioApproval;
  effort: StudioEffort | null;
  plan: boolean;
  address: string | null;
  recipient: string | null;
}
