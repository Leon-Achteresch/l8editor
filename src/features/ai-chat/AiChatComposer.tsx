import { ArrowUp } from "lucide-react";
import type { FormEvent, KeyboardEvent } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { Textarea } from "@/components/ui/textarea";
import type { AiChatComposerProps } from "./types/ai-chat-composer";

export function AiChatComposer({ busy, text, onTextChange, onSend, inputRef }: AiChatComposerProps) {
  const ready = Boolean(text.trim()) && !busy;
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!ready) return;
    onSend(text.trim());
    onTextChange("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); }
  };
  return <form className="ai-chat-composer" onSubmit={submit}>
    <Textarea ref={inputRef} aria-label="Nachricht" placeholder="Änderung, Problem oder Idee …" rows={2} value={text} onChange={(event) => onTextChange(event.target.value)} onKeyDown={onKeyDown} />
    <IconButton type="submit" variant="default" icon={<ArrowUp size={15} />} title="Senden" tooltip="Enter · Umschalt + Enter für neue Zeile" tooltipSide="top" disabled={!ready} />
  </form>;
}
