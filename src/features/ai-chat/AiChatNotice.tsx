import { Button } from "@/components/ui/button";
import type { AiChatNoticeProps } from "./types/ai-chat-notice";

export function AiChatNotice({ message, onRetry }: AiChatNoticeProps) {
  return <div className="ai-chat-notice" role="alert">
    <span>{message}</span>
    {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Erneut versuchen</Button>}
  </div>;
}
