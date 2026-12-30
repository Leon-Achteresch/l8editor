import type { RefObject } from "react";

export interface VoiceStreamProps {
  stream: MediaStream;
}

export interface VoiceComposerOptions {
  input: RefObject<HTMLTextAreaElement | null>;
  onSend: () => void;
}
