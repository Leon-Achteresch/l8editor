import { Button } from "@/components/ui/button";
import { AiLoginSteps } from "./AiLoginSteps";
import type { AiChatCliSetupProps } from "./types/ai-chat-cli-setup";

export function AiChatCliSetup({ hint, command, checking, onRecheck }: AiChatCliSetupProps) {
  return <div className="ai-chat-key" role="status">
    {command ? <AiLoginSteps command={command} /> : <p>{hint}</p>}
    <Button disabled={checking} onClick={onRecheck}>{checking ? "Wird geprüft …" : "Erneut prüfen"}</Button>
  </div>;
}
