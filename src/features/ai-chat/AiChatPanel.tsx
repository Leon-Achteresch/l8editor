import { KeyRound, SquarePen, X } from "lucide-react";
import { toast } from "sonner";
import { IconButton } from "@/components/interaction/IconButton";
import { Spinner } from "@/components/ui/spinner";
import { AiChatConversation } from "./AiChatConversation";
import { AiChatKeyForm } from "./AiChatKeyForm";
import { AiConfirmDialog } from "./AiConfirmDialog";
import { AiProfileSelect } from "./AiProfileSelect";
import { useAiChat } from "./hooks/use-ai-chat";
import { useAiProfile } from "./hooks/use-ai-profile";
import { useAnthropicKey } from "./hooks/use-anthropic-key";
import { useConfirmRequests } from "./hooks/use-confirm-requests";
import type { AiChatPanelProps } from "./types/ai-chat-panel";
import "./ai-chat.css";

export function AiChatPanel({ open, onClose }: AiChatPanelProps) {
  const key = useAnthropicKey();
  const ai = useAiProfile();
  const confirmations = useConfirmRequests();
  const anthropic = ai.profile === "anthropic";
  const keyReady = key.status?.set === true;
  const ready = anthropic ? keyReady : true;
  const chat = useAiChat(ready && ai.model ? { profile: ai.profile, model: ai.model } : null);
  const forgetKey = async () => {
    const failure = await key.clear();
    if (failure) toast.error(failure);
    else chat.reset();
  };
  const choose = (profile: typeof ai.profile) => {
    chat.reset();
    ai.choose(profile);
  };
  return <aside className="ai-chat" aria-label="KI-Chat" hidden={!open} inert={!open}>
    <header className="ai-chat-header">
      <h2>KI-Chat</h2>
      <AiProfileSelect profiles={ai.profiles} value={ai.profile} disabled={chat.busy} onChange={choose} />
      <IconButton icon={<SquarePen size={15} />} title="Neues Gespräch" tooltip="Neues Gespräch" disabled={!chat.messages.length} onClick={chat.reset} />
      {anthropic && keyReady && <IconButton icon={<KeyRound size={15} />} title="API-Key entfernen" tooltip={`Anthropic-Key …${key.status?.last4 ?? ""} aus dem Schlüsselbund entfernen`} onClick={() => void forgetKey()} />}
      <IconButton icon={<X size={15} />} title="Schließen" tooltip="KI-Chat schließen" onClick={onClose} />
    </header>
    {anthropic && !key.status && <p className="ai-chat-status" role="status"><Spinner aria-hidden="true" />Schlüsselbund wird gelesen …</p>}
    {anthropic && key.status && !keyReady && <AiChatKeyForm error={key.error} onSave={key.save} />}
    {ai.modelError && <p className="ai-chat-notice" role="alert">{ai.modelError}</p>}
    {ready && <AiChatConversation chat={chat} />}
    <AiConfirmDialog request={confirmations.request} onAnswer={confirmations.answer} />
  </aside>;
}
