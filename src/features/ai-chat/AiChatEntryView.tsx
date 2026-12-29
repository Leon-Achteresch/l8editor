import { Paperclip, Undo2 } from "lucide-react";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { AiMarkdown } from "./AiMarkdown";
import { AiToolSteps } from "./AiToolSteps";
import { CHAT_CARDS } from "./lib/chat-cards";
import type { AiChatEntryViewProps } from "./types/ai-chat-entry-view";

export function AiChatEntryView({ entry, chat, results, running }: AiChatEntryViewProps) {
  if (entry.kind === "user") return <Bubble align="end" variant="secondary"><BubbleContent className="ai-chat-text">
    {entry.images.length > 0 && <div className="ai-chat-images" data-reference={entry.reference !== null || undefined}>{entry.images.map((image, index) => <img key={index} src={`data:${image.media_type};base64,${image.data}`} alt={`Anhang ${index + 1}`} />)}</div>}
    {entry.reference !== null && <span className="ai-reference-label">{entry.reference}</span>}
    {entry.text}
    {entry.report && <small className="ai-chat-attached"><Paperclip size={11} aria-hidden="true" />Technische Angaben</small>}
  </BubbleContent></Bubble>;
  if (entry.kind === "note") return <p className="ai-chat-status">{entry.text}</p>;
  if (entry.kind === "text") return <Bubble variant="ghost"><BubbleContent><AiMarkdown text={entry.text} /></BubbleContent></Bubble>;
  if (entry.kind === "steps") return <AiToolSteps calls={entry.calls} results={results} running={running} />;
  if (entry.kind === "card") {
    const Card = CHAT_CARDS.get(entry.call.name);
    return Card ? <Card call={entry.call} result={results.get(entry.call.id)} arriving={running || (chat.busy && !results.has(entry.call.id))} busy={!chat.ready || chat.pendingCardId !== entry.call.id} onAnswer={(content) => chat.answerCard(entry.call.id, content)} /> : null;
  }
  if (entry.answer.undone) return <p className="ai-chat-status">Zurückgenommen</p>;
  return <Button className="ai-chat-undo" size="sm" variant="ghost" disabled={chat.busy} onClick={() => void chat.undo(entry.answer.id)}><Undo2 aria-hidden="true" />Rückgängig</Button>;
}
