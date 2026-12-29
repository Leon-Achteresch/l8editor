import { useEffect, useRef, useState } from "react";
import { Illustration } from "@/components/illustration/Illustration";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ReportRequestNotice } from "@/features/feedback/ReportRequestNotice";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import { readReport } from "@/features/feedback/lib/read-report";
import { useEditorStageStore } from "@/stores/editor-stage-store";
import { GuideLibrary } from "@/features/guide/GuideLibrary";
import { AiChatComposer } from "./AiChatComposer";
import { AiChatEntryView } from "./AiChatEntryView";
import { AiChatSuggestions } from "./AiChatSuggestions";
import { useGuideHelp } from "./hooks/use-guide-help";
import { useStickToEnd } from "./hooks/use-stick-to-end";
import { chatEntries } from "./lib/chat-entries";
import { CONTEXT_TOO_LONG } from "./lib/context-limit";
import { SUGGESTIONS } from "./lib/suggestions";
import { toolResults } from "./lib/tool-results";
import { useReferenceDrop } from "./reference/hooks/use-reference-drop";
import { useReferenceVideo } from "./reference/hooks/use-reference-video";
import { REFERENCE_REQUEST, referenceBlocks } from "./reference/lib/reference-message";
import { ReferenceCard } from "./reference/ReferenceCard";
import type { AiChatConversationProps } from "./types/ai-chat-conversation";

export function AiChatConversation({ chat, mode, onModeChange }: AiChatConversationProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const stage = useEditorStageStore((state) => state.stage);
  const { log, onScroll, stick, jump } = useStickToEnd(chat.messages.length > 0, chat.messages, chat.liveText, chat.busy, chat.error);
  const pick = (text: string) => { setDraft(text); input.current?.focus(); };
  const request = useFeedbackStore((state) => state.request);
  const endRequest = useFeedbackStore((state) => state.endRequest);
  const [preparing, setPreparing] = useState(false);
  const latest = useRef(chat);
  useEffect(() => { latest.current = chat; });
  const send = async (text: string) => {
    jump();
    if (!request) { chat.send(text); return; }
    setPreparing(true);
    try {
      const report = await readReport(request, text);
      if (!latest.current.ready) { setDraft((typed) => typed ? `${text}\n${typed}` : text); return; }
      latest.current.send(report.words, [{ type: "text", text: report.context }]);
      endRequest();
    }
    finally { setPreparing(false); }
  };
  useEffect(() => { if (request) input.current?.focus(); }, [request]);
  useGuideHelp(chat.ready && !chat.busy && !preparing, (text) => void send(text));
  const attaches = mode === "do" && !request;
  const reference = useReferenceVideo();
  const dropping = useReferenceDrop(attaches && chat.ready && !chat.busy, (path) => void reference.read(path));
  const submit = (text: string) => {
    if (!attaches || !reference.video) { void send(text); return; }
    jump();
    chat.send(text || REFERENCE_REQUEST, referenceBlocks(reference.video, reference.wish));
    reference.clear();
  };
  const results = toolResults(chat.messages, chat.pendingResults);
  const entries = chatEntries(chat.messages, chat.answers, chat.liveText);
  const last = entries.at(-1);
  const waiting = chat.busy && last?.kind !== "steps" && !chat.liveText;
  return <>
    <div ref={log} className="ai-chat-log" role="log" aria-live="polite" aria-busy={chat.busy} tabIndex={0} aria-label="Gespräch" onScroll={onScroll} onLoadCapture={stick}>
      {!entries.length && mode === "show" && <GuideLibrary />}
      {!entries.length && mode === "do" && <div className="ai-chat-empty"><Illustration name="feedback" size={132} /><p>Sag, was ich im Projekt ändern soll, oder beschreib ein Problem oder einen Wunsch.</p>{!request && <AiChatSuggestions suggestions={SUGGESTIONS[stage]} onPick={pick} />}</div>}
      {entries.map((entry) => <AiChatEntryView key={entry.key} entry={entry} chat={chat} results={results} running={chat.busy && entry === last} />)}
      {chat.stopping ? <p className="ai-chat-status"><Spinner aria-hidden="true" />Wird gestoppt …</p>
        : waiting && <p className="ai-chat-status"><Spinner aria-hidden="true" />Denkt nach …</p>}
      {chat.error && <div className="ai-chat-error" role="alert">
        <span>{chat.error.message}</span>
        {chat.error.message === CONTEXT_TOO_LONG
          ? <Button size="sm" variant="secondary" onClick={chat.reset}>Neues Gespräch</Button>
          : chat.error.retry && <Button size="sm" variant="secondary" disabled={!chat.ready} onClick={chat.retry}>Erneut versuchen</Button>}
      </div>}
    </div>
    {chat.long && <p className="ai-chat-status ai-chat-long">Langes Gespräch: Jede Nachricht schickt den Verlauf mit. Ein neues Gespräch verbraucht weniger.</p>}
    {chat.studioRunning && <p className="ai-chat-status" role="status">Das KI-Studio arbeitet gerade. Danach geht es hier weiter.</p>}
    {request && <ReportRequestNotice request={request} />}
    {attaches && <ReferenceCard reference={reference} />}
    <AiChatComposer ready={chat.ready && !preparing} busy={chat.busy} stopping={chat.stopping} text={draft} mode={mode} reference={attaches ? reference : null} onModeChange={onModeChange} onTextChange={setDraft} onSend={submit} onStop={chat.stop} inputRef={input} />
    <p className="ai-chat-drop" data-over={dropping || undefined} aria-hidden={!dropping}>Als Stilvorlage anhängen</p>
  </>;
}
