import { KeyRound, SquarePen, X } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { AiChatConversation } from "./AiChatConversation";
import { AiChatKeyForm } from "./AiChatKeyForm";
import { useAiChat } from "./hooks/use-ai-chat";
import { useAnthropicKey } from "./hooks/use-anthropic-key";
import type { AiChatPanelProps } from "./types/ai-chat-panel";
import "./ai-chat.css";

export function AiChatPanel({ open, onClose }: AiChatPanelProps) {
  const key = useAnthropicKey();
  const chat = useAiChat();
  const ready = key.status?.set === true;
  const forgetKey = () => { chat.reset(); void key.clear(); };
  return <aside className="ai-chat" aria-label="KI-Chat" hidden={!open} inert={!open}>
    <header className="ai-chat-header">
      <h2>KI-Chat</h2>
      {ready && <>
        <IconButton icon={<SquarePen size={15} />} title="Neues Gespräch" tooltip="Neues Gespräch" disabled={!chat.messages.length} onClick={chat.reset} />
        <IconButton icon={<KeyRound size={15} />} title="API-Key entfernen" tooltip={`Anthropic-Key …${key.status?.last4 ?? ""} aus dem Schlüsselbund entfernen`} onClick={forgetKey} />
      </>}
      <IconButton icon={<X size={15} />} title="Schließen" tooltip="KI-Chat schließen" onClick={onClose} />
    </header>
    {key.status && (ready ? <AiChatConversation chat={chat} /> : <AiChatKeyForm error={key.error} onSave={key.save} />)}
  </aside>;
}
