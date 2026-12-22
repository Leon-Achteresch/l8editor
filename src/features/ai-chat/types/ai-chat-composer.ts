import type { Ref } from "react";

export interface AiChatComposerProps {
  ready: boolean;
  busy: boolean;
  stopping: boolean;
  text: string;
  onTextChange: (text: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  inputRef?: Ref<HTMLTextAreaElement>;
}
