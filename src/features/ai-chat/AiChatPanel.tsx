import { KeyRound, SquarePen, Unplug, X } from "lucide-react";
import { toast } from "sonner";
import { IconButton } from "@/components/interaction/IconButton";
import { Spinner } from "@/components/ui/spinner";
import { useLicense } from "@/features/license/hooks/use-license";
import { hasPro } from "@/features/license/lib/license";
import { AiChatConversation } from "./AiChatConversation";
import { AiChatEndpointForm } from "./AiChatEndpointForm";
import { AiChatKeyForm } from "./AiChatKeyForm";
import { AiChatNotice } from "./AiChatNotice";
import { AiChatProGate } from "./AiChatProGate";
import { AiModelSelect } from "./AiModelSelect";
import { AiProfileSelect } from "./AiProfileSelect";
import { useAiChat } from "./hooks/use-ai-chat";
import { useAiModels } from "./hooks/use-ai-models";
import { useAiProfile } from "./hooks/use-ai-profile";
import { useAnthropicKey } from "./hooks/use-anthropic-key";
import { useCustomEndpoint } from "./hooks/use-custom-endpoint";
import { useToolSupport } from "./hooks/use-tool-support";
import type { AiChatPanelProps } from "./types/ai-chat-panel";
import "./ai-chat.css";

const NO_TOOLS = "Dieses Modell kann keine Werkzeuge aufrufen. Wähle ein anderes Modell.";

export function AiChatPanel({ open, onClose }: AiChatPanelProps) {
  const license = useLicense();
  const locked = license.status ? !hasPro(license.status) : false;
  const key = useAnthropicKey();
  const ai = useAiProfile();
  const endpoint = useCustomEndpoint(ai.replaceProfiles);
  const anthropic = ai.profile === "anthropic";
  const custom = ai.profile === "custom";
  const keyReady = key.status?.set === true;
  const endpointReady = ai.current?.ready === true;
  const ready = !license.isPending && !locked && (anthropic ? keyReady : custom ? endpointReady : true);
  const models = useAiModels(ai.current, ready);
  const tools = useToolSupport(ready ? ai.current : null, models.model);
  const chat = useAiChat(ready && models.model && !tools.missing ? { profile: ai.profile, model: models.model } : null);
  const report = (failure: string | null) => {
    if (failure) toast.error(failure);
    else chat.reset();
  };
  const choose = (profile: typeof ai.profile) => {
    chat.reset();
    ai.choose(profile);
  };
  return <aside className="ai-chat" aria-label="KI-Chat" hidden={!open} inert={!open}>
    <header className="ai-chat-header">
      <h2 className="sr-only">KI-Chat</h2>
      <div className="ai-chat-pickers">
        <AiProfileSelect profiles={ai.profiles} value={ai.profile} disabled={chat.busy} onChange={choose} />
        {ready && <AiModelSelect models={models.models} value={models.model} loading={models.loading} disabled={chat.busy} onChange={models.choose} />}
      </div>
      <IconButton icon={<SquarePen size={15} />} title="Neues Gespräch" tooltip="Neues Gespräch" disabled={!chat.messages.length} onClick={chat.reset} />
      {anthropic && keyReady && <IconButton icon={<KeyRound size={15} />} title="API-Key entfernen" tooltip={`Anthropic-Key …${key.status?.last4 ?? ""} aus dem Schlüsselbund entfernen`} onClick={() => void key.clear().then(report)} />}
      {custom && endpointReady && <IconButton icon={<Unplug size={15} />} title="Endpunkt entfernen" tooltip={`${ai.current?.baseUrl ?? "Eigenen Endpunkt"} und Key aus dem Schlüsselbund entfernen`} disabled={chat.busy} onClick={() => void endpoint.remove().then(report)} />}
      <IconButton icon={<X size={15} />} title="Schließen" tooltip="KI-Chat schließen" onClick={onClose} />
    </header>
    {locked && <AiChatProGate />}
    {!locked && anthropic && !key.status && <p className="ai-chat-status" role="status"><Spinner aria-hidden="true" />Schlüsselbund wird gelesen …</p>}
    {!locked && anthropic && key.status && !keyReady && <AiChatKeyForm error={key.error} onSave={key.save} />}
    {!locked && custom && ai.current && !endpointReady && <AiChatEndpointForm error={endpoint.error} onSave={endpoint.save} />}
    {ready && models.error && <AiChatNotice message={models.error} onRetry={models.retry} />}
    {ready && tools.missing && <AiChatNotice message={NO_TOOLS} onRetry={tools.recheck} />}
    {ready && <AiChatConversation chat={chat} />}
  </aside>;
}
