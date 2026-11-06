import { ArrowUp } from "lucide-react";
import { useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { Textarea } from "@/components/ui/textarea";
import type { AiChatComposerProps } from "./types/ai-chat-composer";

export function AiChatComposer({ busy, onSend }: AiChatComposerProps) {
  const [text, setText] = useState("");
  const ready = Boolean(text.trim()) && !busy;
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!ready) return;
    onSend(text.trim());
    setText("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); }
  };
  return <form className="ai-chat-composer" onSubmit={submit}>
    <Textarea aria-label="Nachricht" placeholder="Problem oder Idee beschreiben …" rows={2} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onKeyDown} />
    <IconButton type="submit" variant="default" icon={<ArrowUp size={15} />} title="Senden" tooltip="Enter · Umschalt + Enter für neue Zeile" tooltipSide="top" disabled={!ready} />
  </form>;
}
