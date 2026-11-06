import type { DraftState, IssueDraft } from "./ai-chat";

export interface AiIssueDraftCardProps {
  draft: IssueDraft;
  state: DraftState;
  busy: boolean;
  onConfirm: () => void;
  onDiscard: () => void;
}
