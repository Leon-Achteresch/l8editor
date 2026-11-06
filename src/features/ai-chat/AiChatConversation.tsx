import { useEffect, useRef } from "react";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { AiChatComposer } from "./AiChatComposer";
import { AiIssueDraftCard } from "./AiIssueDraftCard";
import { DRAFT_ISSUE_TOOL, parseIssueDraft } from "./lib/issue-prompt";
import type { DraftState } from "./types/ai-chat";
import type { AiChatConversationProps } from "./types/ai-chat-conversation";

export function AiChatConversation({ chat }: AiChatConversationProps) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [chat.messages, chat.busy, chat.error]);
  const draftState = (id: string): DraftState => {
    const issue = chat.issues[id];
    if (issue) return { status: "created", ...issue };
    return id === chat.pendingId ? { status: "pending" } : { status: "discarded" };
  };
  return <>
    <div className="ai-chat-log" role="log" aria-live="polite" aria-busy={chat.busy}>
      {!chat.messages.length && <p className="ai-chat-empty">Schreib ein Problem, eine Idee oder eine Stichpunktliste. Ich frage bei Bedarf nach und lege daraus GitHub-Issues an.</p>}
      {chat.messages.flatMap((message, index) => message.content.map((block, part) => {
        const key = `${index}:${part}`;
        if (block.type === "text" && block.text.trim()) {
          const own = message.role === "user";
          return <Bubble key={key} align={own ? "end" : "start"} variant={own ? "secondary" : "ghost"}><BubbleContent className="ai-chat-text">{block.text}</BubbleContent></Bubble>;
        }
        if (block.type !== "tool_use" || block.name !== DRAFT_ISSUE_TOOL) return null;
        const draft = parseIssueDraft(block.input);
        if (!draft) return null;
        return <AiIssueDraftCard key={block.id} draft={draft} state={draftState(block.id)} busy={chat.busy} onConfirm={() => { void chat.confirm(block.id, draft); }} onDiscard={() => chat.discard(block.id)} />;
      }))}
      {chat.busy && <p className="ai-chat-status"><Spinner aria-hidden="true" />Denkt nach …</p>}
      {chat.error && <div className="ai-chat-error" role="alert">
        <span>{chat.error}</span>
        {chat.messages.at(-1)?.role === "user" && <Button size="sm" variant="secondary" onClick={chat.retry}>Erneut versuchen</Button>}
      </div>}
      <div ref={end} />
    </div>
    <AiChatComposer busy={chat.busy} onSend={chat.send} />
  </>;
}
