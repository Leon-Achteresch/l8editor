import { Button } from "@/components/ui/button";
import type { StudioNoticeProps } from "./types/studio-chat-props";

export function StudioNotice({ message, action, onAction, other, onOther }: StudioNoticeProps) {
  return <div className="ai-chat-notice studio-notice" role="alert">
    <span>{message}</span>
    <span className="studio-notice-actions">
      <Button size="sm" variant="secondary" onClick={onAction}>{action}</Button>
      <Button size="sm" variant="ghost" onClick={onOther}>{other}</Button>
    </span>
  </div>;
}
