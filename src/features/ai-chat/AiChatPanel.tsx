import { KeyRound, SquarePen, X } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { AiChatConversation } from "./AiChatConversation";
import { AiChatKeyForm } from "./AiChatKeyForm";
import { useAiChat } from "./hooks/use-ai-chat";
import { useAnthropicKey } from "./hooks/use-anthropic-key";
import type { AiChatPanelProps } from "./types/ai-chat-panel";
import "./ai-chat.css";

export function AiChatPanel({ open, onClose }: AiChatPanelProps) {
  const { apiKey, save, clear } = useAnthropicKey();
  const chat = useAiChat(apiKey);
  const forgetKey = () => { chat.reset(); clear(); };
  return <aside className="ai-chat" aria-label="KI-Chat" hidden={!open} inert={!open}>
    <header className="ai-chat-header">
      <h2>KI-Chat</h2>
      {apiKey && <>
        <IconButton icon={<SquarePen size={15} />} title="Neues Gespräch" tooltip="Neues Gespräch" disabled={!chat.messages.length} onClick={chat.reset} />
        <IconButton icon={<KeyRound size={15} />} title="API-Key entfernen" tooltip="Anthropic-Key von diesem Gerät entfernen" onClick={forgetKey} />
      </>}
      <IconButton icon={<X size={15} />} title="Schließen" tooltip="KI-Chat schließen" onClick={onClose} />
    </header>
    {apiKey ? <AiChatConversation chat={chat} /> : <AiChatKeyForm onSave={save} />}
  </aside>;
}
