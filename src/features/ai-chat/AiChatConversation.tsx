import { Fragment, useEffect, useRef, useState } from "react";
import { Undo2 } from "lucide-react";
import { Illustration } from "@/components/illustration/Illustration";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useEditorStageStore } from "@/stores/editor-stage-store";
import { AiChatComposer } from "./AiChatComposer";
import { AiIssueDraftCard } from "./AiIssueDraftCard";
import { AiChatSuggestions } from "./AiChatSuggestions";
import { AiToolStep } from "./AiToolStep";
import { CONTEXT_TOO_LONG } from "./lib/context-limit";
import { DRAFT_ISSUE_TOOL, parseIssueDraft } from "./lib/issue-prompt";
import { SUGGESTIONS } from "./lib/suggestions";
import { toolResults } from "./lib/tool-results";
import type { DraftState, ToolUseBlock } from "./types/ai-chat";
import type { AiChatConversationProps } from "./types/ai-chat-conversation";

export function AiChatConversation({ chat }: AiChatConversationProps) {
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const stage = useEditorStageStore((state) => state.stage);
  const pick = (text: string) => { setDraft(text); input.current?.focus(); };
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [chat.messages, chat.busy, chat.error]);
  const results = toolResults(chat.messages, chat.pendingResults);
  const draftState = (id: string): DraftState => {
    const url = chat.issues[id];
    if (url) return { status: "opened", url };
    return id === chat.pendingId ? { status: "pending" } : { status: "discarded" };
  };
  return <>
    <div className="ai-chat-log" role="log" aria-live="polite" aria-busy={chat.busy}>
      {!chat.messages.length && <div className="ai-chat-empty"><Illustration name="feedback" size={132} /><p>Sag, was ich im Projekt ändern soll, oder beschreib ein Problem oder eine Idee für ein GitHub-Issue.</p><AiChatSuggestions suggestions={SUGGESTIONS[stage]} onPick={pick} /></div>}
      {chat.messages.map((message, index) => {
        const own = message.role === "user";
        const steps = message.content.filter((block): block is ToolUseBlock => block.type === "tool_use" && block.name !== DRAFT_ISSUE_TOOL);
        const answer = chat.answers.find((entry) => entry.end === index);
        return <Fragment key={index}>
          {message.content.map((block, part) => block.type === "text" && block.text.trim()
            ? <Bubble key={part} align={own ? "end" : "start"} variant={own ? "secondary" : "ghost"}><BubbleContent className="ai-chat-text">{block.text}</BubbleContent></Bubble>
            : null)}
          {steps.length > 0 && <div className="ai-tool-steps" role="list" aria-label="Werkzeugschritte">
            {steps.map((call) => <AiToolStep key={call.id} call={call} result={results.get(call.id)} />)}
          </div>}
          {message.content.map((block) => {
            const draft = block.type === "tool_use" && block.name === DRAFT_ISSUE_TOOL ? parseIssueDraft(block.input) : null;
            if (!draft || block.type !== "tool_use") return null;
            return <AiIssueDraftCard key={block.id} draft={draft} state={draftState(block.id)} busy={chat.busy} onConfirm={() => { void chat.confirm(block.id, draft); }} onDiscard={() => chat.discard(block.id)} />;
          })}
          {answer && <Button className="ai-chat-undo" size="sm" variant="ghost" disabled={chat.busy} onClick={() => { void chat.undo(answer.id); }}><Undo2 aria-hidden="true" />Rückgängig</Button>}
        </Fragment>;
      })}
      {chat.busy && <p className="ai-chat-status"><Spinner aria-hidden="true" />Denkt nach …</p>}
      {chat.error && <div className="ai-chat-error" role="alert">
        <span>{chat.error}</span>
        {chat.error === CONTEXT_TOO_LONG
          ? <Button size="sm" variant="secondary" onClick={chat.reset}>Neues Gespräch</Button>
          : chat.messages.at(-1)?.role === "user" && <Button size="sm" variant="secondary" onClick={chat.retry}>Erneut versuchen</Button>}
      </div>}
      <div ref={end} />
    </div>
    <AiChatComposer busy={chat.busy || !chat.ready} text={draft} onTextChange={setDraft} onSend={chat.send} inputRef={input} />
  </>;
}
