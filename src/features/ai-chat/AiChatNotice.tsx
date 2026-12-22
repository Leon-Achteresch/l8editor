import { Button } from "@/components/ui/button";
import type { AiChatNoticeProps } from "./types/ai-chat-notice";

export function AiChatNotice({ message, action = "Erneut versuchen", onAction }: AiChatNoticeProps) {
  return <div className="ai-chat-notice" role="alert">
    <span>{message}</span>
    <Button size="sm" variant="secondary" onClick={onAction}>{action}</Button>
  </div>;
}
