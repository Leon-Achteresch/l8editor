import type { StudioApproval, StudioEffort } from "./studio-turn";

export interface StudioSettings {
  approval: StudioApproval;
  effort: StudioEffort | null;
}
