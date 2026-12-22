import { Button } from "@/components/ui/button";
import type { AiChatCliSetupProps } from "./types/ai-chat-cli-setup";

export function AiChatCliSetup({ hint, checking, onRecheck }: AiChatCliSetupProps) {
  return <div className="ai-chat-key" role="status">
    <p>{hint}</p>
    <Button disabled={checking} onClick={onRecheck}>{checking ? "Wird geprüft …" : "Erneut prüfen"}</Button>
  </div>;
}
