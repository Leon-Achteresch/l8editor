import { Button } from "@/components/ui/button";

export function AiChatProGate() {
  return <div className="ai-chat-key" role="status">
    <p>Der KI-Agent gehört zu l8editor Pro. Die Testphase ist abgelaufen; Bearbeitung und Export bleiben frei.</p>
    <Button asChild><a href="#/settings/license">Lizenz öffnen</a></Button>
  </div>;
}
