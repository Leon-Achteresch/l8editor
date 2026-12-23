import { ArrowUp, Square } from "lucide-react";
import type { FormEvent, KeyboardEvent } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { Textarea } from "@/components/ui/textarea";
import { AiAnswerMode } from "./AiAnswerMode";
import type { AiChatComposerProps } from "./types/ai-chat-composer";

const PLACEHOLDERS = { do: "Änderung, Problem oder Idee …", show: "Was möchtest du können?" };

export function AiChatComposer({ ready, busy, stopping, text, mode, onModeChange, onTextChange, onSend, onStop, inputRef }: AiChatComposerProps) {
  const sendable = ready && !busy && Boolean(text.trim());
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!sendable) return;
    onSend(text.trim());
    onTextChange("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && busy) { event.preventDefault(); onStop(); }
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submit(); }
  };
  return <form className="ai-chat-composer" onSubmit={submit}>
    <AiAnswerMode mode={mode} onChange={onModeChange} />
    <Textarea ref={inputRef} aria-label="Nachricht" placeholder={PLACEHOLDERS[mode]} rows={2} value={text} onChange={(event) => onTextChange(event.target.value)} onKeyDown={onKeyDown} />
    {busy
      ? <IconButton key="stop" variant="default" icon={<Square size={13} fill="currentColor" />} title="Stoppen" tooltip="Escape" tooltipSide="top" disabled={stopping} onClick={onStop} />
      : <IconButton key="send" type="submit" variant="default" icon={<ArrowUp size={15} />} title="Senden" tooltip="Enter · Umschalt + Enter für neue Zeile" tooltipSide="top" disabled={!sendable} />}
  </form>;
}
