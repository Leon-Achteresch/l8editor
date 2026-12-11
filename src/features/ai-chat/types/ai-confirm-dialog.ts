import type { AiConfirmRequest } from "./ai-confirm-request";

export interface AiConfirmDialogProps {
  request: AiConfirmRequest | null;
  onAnswer: (approve: boolean) => void;
}
