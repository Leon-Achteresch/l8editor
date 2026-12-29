import { KeyRound, Settings2, SquarePen, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { IconButton } from "@/components/interaction/IconButton";
import { Spinner } from "@/components/ui/spinner";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { UnsentReport } from "@/features/feedback/UnsentReport";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import { useLicense } from "@/features/license/hooks/use-license";
import { hasPro } from "@/features/license/lib/license";
import { GuideLibrary } from "@/features/guide/GuideLibrary";
import { AiDataNotice } from "@/features/privacy/AiDataNotice";
import { useDataNotice } from "@/features/privacy/hooks/use-data-notice";
import { dataRecipient } from "@/features/privacy/lib/data-recipient";
import { AiChatCliSetup } from "./AiChatCliSetup";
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
import { useAnswerMode } from "./hooks/use-answer-mode";
import { useAnthropicKey } from "./hooks/use-anthropic-key";
import { useCliStatus } from "./hooks/use-cli-status";
import { useCustomEndpoint } from "./hooks/use-custom-endpoint";
import { useToolSupport } from "./hooks/use-tool-support";
import { isCliProfile, runsLocally } from "./lib/ai-profiles";
import { cardIds } from "./lib/chat-cards";
import type { AiProfileId } from "./types/ai-profile";
import type { AiChatPanelProps } from "./types/ai-chat-panel";
import "./ai-chat.css";

const LOCAL_CHAT = "Dieses Gespräch blieb bisher auf deinem Gerät. Für diesen Anbieter beginnst du ein neues.";
const NO_TOOLS = "Dieses Modell kann keine Werkzeuge aufrufen. Wähle ein anderes Modell.";

export function AiChatPanel({ open, onClose }: AiChatPanelProps) {
  const panel = useRef<HTMLElement>(null);
  const license = useLicense();
  const locked = license.status ? !hasPro(license.status) : false;
  const key = useAnthropicKey();
  const ai = useAiProfile();
  const endpoint = useCustomEndpoint(ai.replaceProfiles);
  const anthropic = ai.profile === "anthropic";
  const custom = ai.profile === "custom";
  const cli = useCliStatus(ai.profile);
  const viaCli = isCliProfile(ai.profile);
  const keyReady = key.status?.set === true;
  const [editingEndpoint, setEditingEndpoint] = useState(false);
  const endpointSaved = custom && ai.current?.ready === true;
  const endpointReady = endpointSaved && !editingEndpoint;
  const ready = !license.isPending && !locked && ai.current !== null && (viaCli ? cli.ready : anthropic ? keyReady : custom ? endpointReady : true);
  const models = useAiModels(ai.current, ready);
  const notice = useDataNotice(ready && ai.current && models.model ? dataRecipient(ai.current, models.model) : null);
  const tools = useToolSupport(ready && !notice.pending ? ai.current : null, models.model);
  const answer = useAnswerMode();
  const chat = useAiChat(ready && ai.profile && ai.current && models.model && !tools.missing && !notice.pending ? { profile: ai.profile, model: models.model, local: runsLocally(ai.current, models.model) } : null, answer.mode);
  const request = useFeedbackStore((state) => state.request);
  const openForm = useFeedbackStore((state) => state.openForm);
  const checking = license.isPending || ai.loading || !ai.profile || (viaCli && cli.checking) || (anthropic && !key.status && !key.error);
  const unavailable = !checking && (!ready || models.error !== null || tools.missing);
  useEffect(() => { if (request && unavailable) openForm(); }, [request, unavailable, openForm]);
  const report = (failure: string | null) => {
    if (failure) toast.error(failure);
  };
  const saveEndpoint = async (baseUrl: string, apiKey: string) => {
    const failure = await endpoint.save(baseUrl, apiKey);
    if (!failure) { setEditingEndpoint(false); models.retry(); }
    return failure;
  };
  const removeEndpoint = () => void endpoint.remove().then((failure) => { report(failure); if (!failure) setEditingEndpoint(false); });
  const acceptNotice = () => {
    notice.accept();
    panel.current?.querySelector<HTMLElement>(".ai-chat-composer textarea")?.focus();
  };
  return <aside ref={panel} className="ai-chat" aria-label="KI-Chat" hidden={!open} inert={!open} data-reference-drop={answer.mode === "do" && !request && chat.ready && !chat.busy ? "on" : "off"}>
    <header className="ai-chat-header">
      <h2 className="sr-only">KI-Chat</h2>
      <div className="ai-chat-pickers">
        <AiProfileSelect profiles={ai.profiles} value={ai.profile} disabled={chat.busy} onChange={(profile: AiProfileId) => ai.choose(profile)} />
        {ready && <AiModelSelect models={models.models} value={models.model} loading={models.loading} disabled={chat.busy} onChange={models.choose} />}
      </div>
      <IconButton icon={<SquarePen size={15} />} title="Neues Gespräch" tooltip="Neues Gespräch" disabled={!chat.messages.length} onClick={chat.reset} />
      {anthropic && keyReady && <IconButton icon={<KeyRound size={15} />} title="API-Key entfernen" tooltip={`Anthropic-API-Key …${key.status?.last4 ?? ""} aus dem Schlüsselbund entfernen`} onClick={() => void key.clear().then(report)} />}
      {custom && endpointReady && <IconButton icon={<Settings2 size={15} />} title="Endpunkt ändern" tooltip={`Adresse und API-Key von ${ai.current?.baseUrl ?? "deinem Endpunkt"} ändern oder entfernen`} disabled={chat.busy} onClick={() => setEditingEndpoint(true)} />}
      <IconButton icon={<X size={15} />} title="Schließen" tooltip="KI-Chat schließen" onClick={onClose} />
    </header>
    {locked && <AiChatProGate />}
    {!locked && !ai.profile && <p className="ai-chat-status" role="status"><Spinner aria-hidden="true" />Anbieter werden gesucht …</p>}
    {!locked && viaCli && cli.checking && !cli.hint && <p className="ai-chat-status" role="status"><Spinner aria-hidden="true" />Anmeldung wird geprüft …</p>}
    {!locked && viaCli && cli.hint && <AiChatCliSetup hint={cli.hint} command={cli.command} checking={cli.checking} onRecheck={cli.recheck} />}
    {!locked && anthropic && !key.status && <p className="ai-chat-status" role="status"><Spinner aria-hidden="true" />Schlüsselbund wird gelesen …</p>}
    {!locked && anthropic && key.status && !keyReady && <AiChatKeyForm error={key.error} onSave={key.save} />}
    {!locked && custom && ai.current && !endpointReady && <AiChatEndpointForm key={String(endpointSaved)} baseUrl={endpointSaved ? ai.current.baseUrl : null} error={endpoint.error} onSave={saveEndpoint} onCancel={() => { endpoint.dismissError(); setEditingEndpoint(false); }} onRemove={removeEndpoint} />}
    {notice.pending && <AiDataNotice recipient={notice.pending} onAccept={acceptNotice} />}
    {ready && models.error && <AiChatNotice message={models.error} onAction={models.retry} />}
    {ready && tools.missing && <AiChatNotice message={NO_TOOLS} onAction={tools.recheck} />}
    {ready && chat.staysLocal && <AiChatNotice message={LOCAL_CHAT} action="Neues Gespräch" onAction={chat.reset} />}
    <UnsentReport shownIds={ready ? cardIds(chat.messages) : []} />
    {ready ? <AiChatConversation chat={chat} mode={answer.mode} onModeChange={answer.choose} /> : <>
      <div className="ai-chat-guides"><GuideLibrary /></div>
      <Button className="ai-chat-without" size="sm" variant="ghost" onClick={() => openForm()}>Problem ohne KI melden</Button>
    </>}
  </aside>;
}
