import type { DataRecipient } from "./data-recipient";

export interface AiDataNoticeProps {
  recipient: DataRecipient;
  onAccept: () => void;
}
