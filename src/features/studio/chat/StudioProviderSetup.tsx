import { AiChatCliSetup } from "@/features/ai-chat/AiChatCliSetup";
import { AiChatEndpointForm } from "@/features/ai-chat/AiChatEndpointForm";
import { AiChatKeyForm } from "@/features/ai-chat/AiChatKeyForm";
import { AiChatNotice } from "@/features/ai-chat/AiChatNotice";
import { AiChatProGate } from "@/features/ai-chat/AiChatProGate";
import { AiDataNotice } from "@/features/privacy/AiDataNotice";
import { toast } from "@/lib/toast";
import { StudioNotice } from "./StudioNotice";
import type { StudioProviderProps } from "../types/studio-provider";
import "@/features/ai-chat/ai-chat.css";

const KEY_INTRO = "Mit deinem Anthropic-API-Key baut Claude dein Video. Die Nutzung rechnest du direkt mit Anthropic ab.";
const NO_TOOLS = "Dieses Modell kann keine Werkzeuge aufrufen. Wähle unten ein anderes Modell.";

export function StudioProviderSetup({ provider }: StudioProviderProps) {
  const { locked, ai, cli, viaCli, anthropic, custom, key, keyReady, endpoint, endpointSaved, editing, ready, models, notice, tools } = provider;
  const contents = locked ? <AiChatProGate />
    : viaCli && cli.hint ? <AiChatCliSetup hint={cli.hint.replace("wähle oben", "wähl unten")} command={cli.command} checking={cli.checking} onRecheck={cli.recheck} />
      : anthropic && key.status && !keyReady ? <AiChatKeyForm intro={KEY_INTRO} error={key.error} onSave={key.save} />
        : custom && ai.current && (!endpointSaved || editing) ? <AiChatEndpointForm key={String(endpointSaved)} baseUrl={endpointSaved ? ai.current.baseUrl : null} error={endpoint.error} onSave={provider.saveEndpoint}
          onCancel={() => { endpoint.dismissError(); provider.setEditing(false); }} onRemove={() => void provider.removeEndpoint().then((failure) => { if (failure) toast.error(failure); })} />
          : ready && models.error && custom ? <StudioNotice message={models.error} action="Adresse ändern" onAction={() => provider.setEditing(true)} other="Erneut versuchen" onOther={models.retry} />
          : ready && models.error ? <AiChatNotice message={models.error} onAction={models.retry} />
            : notice.pending ? <AiDataNotice recipient={notice.pending} onAccept={notice.accept} />
              : ready && tools.missing ? <AiChatNotice message={NO_TOOLS} onAction={tools.recheck} /> : null;
  return contents && <section className="studio-setup" aria-label="KI einrichten">{contents}</section>;
}
