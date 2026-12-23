import type { Ref } from "react";
import type { ReferenceController } from "../reference/types/reference-panel";
import type { AnswerMode } from "./answer-mode";

export interface AiChatComposerProps {
  ready: boolean;
  busy: boolean;
  stopping: boolean;
  text: string;
  mode: AnswerMode;
  reference: ReferenceController | null;
  onModeChange: (mode: AnswerMode) => void;
  onTextChange: (text: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  inputRef?: Ref<HTMLTextAreaElement>;
}
