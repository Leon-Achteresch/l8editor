import { Button } from "@/components/ui/button";
import { openChat } from "@/features/ai-chat/lib/open-chat-event";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingRow } from "./setting-row";

export function AssistantProfileLink() {
  return <SettingsGroup title="KI-Chat">
    <SettingRow id="mcp.profiles" control={<Button variant="secondary" size="sm" onClick={openChat}>KI-Chat öffnen</Button>} />
  </SettingsGroup>;
}
