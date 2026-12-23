import type { AiConfirmRequest } from "./ai-confirm-request";

export interface AiConfirmDialogProps {
  request: AiConfirmRequest | null;
  locked: boolean;
  onAnswer: (approve: boolean) => void;
}
