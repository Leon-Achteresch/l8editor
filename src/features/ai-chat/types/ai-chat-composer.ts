import type { Ref } from "react";

export interface AiChatComposerProps {
  busy: boolean;
  text: string;
  onTextChange: (text: string) => void;
  onSend: (text: string) => void;
  inputRef?: Ref<HTMLTextAreaElement>;
}
